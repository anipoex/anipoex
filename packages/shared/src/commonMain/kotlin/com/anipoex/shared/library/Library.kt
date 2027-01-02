package com.anipoex.shared.library

import com.anipoex.shared.Saved
import com.anipoex.shared.Settings
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.ChangeRefused
import com.anipoex.shared.anilist.TokenRefused
import com.anipoex.shared.anilist.wait
import com.anipoex.shared.session.Session
import com.anipoex.shared.session.SessionState
import com.anipoex.shared.settings.ListRefresh
import com.anipoex.shared.sources.News
import com.anipoex.shared.tracking.Before
import com.anipoex.shared.tracking.Day
import com.anipoex.shared.tracking.Edits
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.Pending
import com.anipoex.shared.tracking.PendingChanges
import com.anipoex.shared.tracking.Read
import com.anipoex.shared.tracking.ReadDates
import com.anipoex.shared.tracking.Relisting
import com.anipoex.shared.tracking.ScoreScale
import com.anipoex.shared.tracking.TrackingForm
import com.anipoex.shared.tracking.edits
import com.anipoex.shared.tracking.says
import com.apollographql.apollo.exception.ApolloException
import kotlin.time.Clock
import kotlin.time.Duration
import kotlin.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.plus
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/** A list to open: [key] is a status, or `custom:` and the user's name for it. */
data class MangaList(val key: String, val title: String, val count: Int) {
  /** Made by the user; the others are the statuses. */
  val custom
    get() = key.startsWith(CUSTOM)
}

internal const val CUSTOM = "custom:"

data class LibraryState(
  /** The six statuses, then the custom lists. Empty until something loads. */
  val lists: List<MangaList> = emptyList(),
  /** Nothing to show yet, and an answer on its way. */
  val loading: Boolean = false,
  val refreshing: Boolean = false,
  /** AniList didn't answer the last time; [lists] are the last known. */
  val failed: Boolean = false,
  /** Moves with every answer and change: the same counts can hold other manga. */
  val revision: Int = 0,
  /** Null until AniList says it: no score can be shown or given. */
  val scale: ScoreScale? = null,
  /** The custom lists' names, in the account's order. */
  val names: List<String> = emptyList(),
  /** The changes AniList doesn't have yet. */
  val waiting: List<Waiting> = emptyList(),
)

/** A manga whose change is still to be sent; when [refused], only if the user says so. */
data class Waiting(
  val manga: Int,
  val title: String,
  val refused: Boolean,
  /** What it does, as "Chapter 12 → 14 · Score 8". */
  val change: String = "",
)

private const val NOT_CREATED = "Couldn't create the list"
private const val NOT_RENAMED = "Couldn't rename the list"
private const val NOT_DELETED = "Couldn't delete the list"

/** The signed-in user's manga. Only [genres] and [browse] may leave the main thread. */
interface Library {
  val state: StateFlow<LibraryState>

  fun refresh(): Job

  /** The app came to the front: asks again when the user wants it to. */
  fun opened(): Job?

  /** Each genre in the list, sorted. */
  fun genres(list: String): List<String>

  fun browse(list: String, search: String, genre: String?, options: ListOptions): List<MangaItem>

  /** Null when the manga is on no list. */
  fun tracking(manga: Int): TrackingForm?

  /** Shows at once and goes to AniList when it can. [before] is what the user saw. */
  fun save(manga: Int, before: TrackingForm, after: TrackingForm): Job?

  fun remove(manga: Int): Job?

  /** Every manga in the list, whatever hides it. */
  fun ids(list: String): Set<Int>

  /** What the manga have in common, with the changes still to be sent. */
  fun picked(manga: Set<Int>): Picked

  /** Each under its own tracking rules; null when all of them have it. */
  fun setStatus(manga: Set<Int>, status: ListStatus, today: Day): Job?

  /** Puts them all in a custom list, or takes them out. */
  fun setList(manga: Set<Int>, list: String, holds: Boolean): Job?

  fun remove(manga: Set<Int>): Job?

  fun retry(manga: Int): Job?

  fun discard(manga: Int)

  /**
   * Adds a custom list to the account. Null once it is there, or why it isn't:
   * it never waits for a connection, as by then the lists may have moved.
   */
  suspend fun createList(name: String): String?

  /** As [createList]: null once done, or why it isn't. Its manga stay in it. */
  suspend fun renameList(from: String, to: String): String?

  /** As [createList]. Its manga stay under their status. */
  suspend fun deleteList(name: String): String?

  /** What to tell the user about a change AniList just turned down. */
  val problems: SharedFlow<String>
}

internal class AniListLibrary(
  private val aniList: AniList,
  private val session: Session,
  saved: Saved,
  private val scope: CoroutineScope,
  private val refresh: ListRefresh = ListRefresh(Settings(saved), saved),
  private val news: (manga: Int, read: Int) -> News = { _, _ -> News() },
  /** AniList took a change; null is on no list. */
  private val landed: (manga: Int, title: String?, before: TrackingForm?, after: TrackingForm?) -> Unit =
    { _, _, _, _ -> },
  private val now: () -> Instant = Clock.System::now,
) : Library {
  private val mutableState = MutableStateFlow(LibraryState(loading = session.token != null))
  override val state: StateFlow<LibraryState> = mutableState

  private val mutableProblems = MutableSharedFlow<String>(extraBufferCapacity = 4)
  override val problems: SharedFlow<String> = mutableProblems

  /** AniList's side; [pending] goes over it, and [shelves] are the two together. */
  private var collection: Collection? = null
  private val pending =
    PendingChanges(saved) { manga ->
      kept(manga)?.run { Before(work.title, form.status, form.progress, form.score) }
    }
  private var shelves = Shelves(emptyList(), emptyList())

  /** Manga added on this device, which the collection doesn't hold yet. */
  private val added = mutableMapOf<Int, Work>()

  /** Being sent for the first time, with the user watching. */
  private val watched = mutableSetOf<Int>()

  /** Whose first send is out: on their way, so nothing calls them waiting yet. */
  private val sending = mutableSetOf<Int>()

  /** One conversation at a time, so an old answer never covers a newer change. */
  private val turn = Mutex()

  /** What runs for one account, stopped when another opens. */
  private var account = child()

  private var load: Job? = null
  private var wake: Job? = null

  init {
    scope.launch {
      session.state
        .map { (it is SessionState.SignedIn) to (it as? SessionState.SignedIn)?.viewer?.id }
        .distinctUntilChanged()
        .collectLatest { (signedIn, viewer) -> open(signedIn, viewer) }
    }
  }

  private suspend fun open(signedIn: Boolean, viewer: Int?) {
    account.cancel()
    account = child()
    load = null
    collection = null
    added.clear()
    watched.clear()
    sending.clear()
    pending.open(viewer)
    show { LibraryState(loading = signedIn, revision = it.revision) }
    if (!signedIn) return
    val known = viewer?.let { aniList.knownLibrary(it) }
    pending.all.keys.forEach { if (known?.find(it) == null) learn(it) }
    // Last, as from then on the lists shown are the user's.
    collection = known
    if (collection != null) show { it.copy(loading = false) }
    refreshIfDue()
  }

  /** Never seen, it is asked for whatever the user chose; and what waits goes out after it. */
  private fun refreshIfDue(): Job? = if (collection == null || pending.waits || refresh.due(now())) refresh() else null

  override fun refresh(): Job = load?.takeIf { it.isActive } ?: account.launch { fetch() }.also { load = it }

  /** While it loads, what the device has isn't known yet. */
  override fun opened(): Job? = if (state.value.loading) load else refreshIfDue()

  override fun genres(list: String): List<String> = shelves[list].flatMap { it.work.genres }.distinct().sorted()

  override fun browse(list: String, search: String, genre: String?, options: ListOptions): List<MangaItem> =
    shelves[list].browse(search, genre, options, news)

  /** What [browse] adds to each manga is another now. */
  fun newsChanged() = mutableState.update { it.copy(revision = it.revision + 1) }

  fun entries(vararg statuses: ListStatus): List<Entry> = statuses.flatMap { shelves[it.key] }

  /** What is known of a manga without asking. */
  fun work(manga: Int): Work? = shelves.find(manga)?.work

  override fun tracking(manga: Int): TrackingForm? = shelves.find(manga)?.form

  /** Whose lists these are, once they are known. */
  val owner: Int?
    get() = pending.viewer.takeIf { collection != null }

  /** AniList has all there is of it. */
  fun settled(manga: Int) = owner != null && pending[manga] == null

  override fun save(manga: Int, before: TrackingForm, after: TrackingForm): Job? {
    val edits = edits(before, after)
    if (edits == Edits()) return null
    return change(manga) { pending.edit(manga, edits, add = before.status == null) }
  }

  /** [save] for what the user did by reading: refused, it waits in Settings instead of being undone. */
  fun keepRead(manga: Int, read: Read): Job? = change(manga, watching = false) { pending.read(manga, read) }

  override fun remove(manga: Int): Job? = change(manga) { pending.remove(manga) }

  override fun ids(list: String): Set<Int> = shelves[list].mapTo(mutableSetOf()) { it.id }

  override fun picked(manga: Set<Int>): Picked {
    val forms = manga.mapNotNull(::tracking)
    val lists =
      state.value.names.map { name ->
        val count = forms.count { name in it.lists }
        PickedList(name, if (count == 0) Held.None else if (count == forms.size) Held.All else Held.Some)
      }
    return Picked(forms.size, forms.map { it.status }.distinct().singleOrNull(), lists)
  }

  override fun setStatus(manga: Set<Int>, status: ListStatus, today: Day): Job? =
    editAll(manga) { form, total ->
      if (form.status == status) form else form.withStatus(status, total, today, ReadDates())
    }

  override fun setList(manga: Set<Int>, list: String, holds: Boolean): Job? =
    editAll(manga) { form, _ ->
      form.copy(lists = if (holds) (form.lists + list).distinct() else form.lists - list)
    }

  override fun remove(manga: Set<Int>): Job? {
    val listed = manga.filter { shelves.find(it) != null }
    return changeAll(listed) { pending.remove(listed) }
  }

  private fun editAll(manga: Set<Int>, edit: (TrackingForm, total: Int?) -> TrackingForm): Job? {
    // Nobody sees the rules at work here: a date with only its year stays.
    val all =
      manga
        .mapNotNull(shelves::find)
        .associate { it.id to edits(it.dated, edit(it.dated, it.work.chapters)) }
        .filterValues { it != Edits() }
    return changeAll(all.keys) { pending.edit(all) }
  }

  override fun retry(manga: Int): Job? = change(manga) { pending.retry(manga) }

  override fun discard(manga: Int) {
    pending.discard(manga)
    show()
    val token = session.token ?: return
    if (pending[manga] != null) account.launch { sendAll(token, listOf(manga)) }
  }

  override suspend fun createList(name: String) = onLists(NOT_CREATED) { create(name.trim()) }

  override suspend fun renameList(from: String, to: String) = onLists(NOT_RENAMED) { relist(from, to.trim(), NOT_RENAMED) }

  override suspend fun deleteList(name: String) = onLists(NOT_DELETED) { relist(name, null, NOT_DELETED) }

  /** On the account's scope, so leaving the page doesn't stop it halfway. */
  private suspend fun onLists(failed: String, change: suspend () -> String?): String? {
    val job = account.async { turn.withLock { change() } }
    job.join()
    // Cancelled when the session ends meanwhile.
    return if (job.isCancelled) failed else job.await()
  }

  private suspend fun create(name: String): String? {
    val token = session.token ?: return NOT_CREATED
    // Every name is sent back, and old ones would restore a list deleted elsewhere.
    if (!pull(token)) return NOT_CREATED
    val lists = collection ?: return NOT_CREATED
    listNameError(name, lists.names)?.let { return it }
    val names = lists.account + name
    if (!setLists(token, names)) return NOT_CREATED
    refresh.outdated()
    collection = Collection(lists.entries, names, lists.scale)
    show()
    // It can already hold manga: the ones a deleted list left at its position.
    refresh()
    return null
  }

  /** Renames a list, or deletes it when [to] is null. */
  private suspend fun relist(from: String, to: String?, failed: String): String? {
    val token = session.token ?: return failed
    if (!pull(token)) return failed
    val lists = collection ?: return failed
    if (from !in lists.names) return if (to == null) null else failed
    if (to != null) listNameError(to, lists.names - from)?.let { return it }
    if (from == to) return null
    val change = Relisting(from, to, if (to == null) movedWithout(from, lists) else emptyMap())
    val names = change.over(lists.account)
    pending.relisting = change
    if (setLists(token, names)) {
      refresh.outdated()
      collection = Collection(lists.entries.map { it.relisted(change) }, names, lists.scale)
      pending.relisted()
      show()
    } else {
      // It may have happened all the same: the names tell, now or later.
      if (!pull(token) || from in collection?.names.orEmpty()) return failed
    }
    account.launch {
      // The device's copy still has the old names, and would open with them.
      if (turn.withLock { pull(token) }) sendAll(token, change.lists.keys)
    }
    return null
  }

  /**
   * AniList keeps an entry's lists by position: without [list], the manga of
   * the later ones move, and its own would come back in the next list made.
   */
  private fun movedWithout(list: String, lists: Collection): Map<Int, List<String>> {
    val moved = lists.account.drop(lists.account.indexOf(list)).toSet()
    return lists.entries
      .mapNotNull { entry ->
        // One being removed isn't shown, but discarding that brings it back.
        val shown = tracking(entry.id)?.lists ?: pending[entry.id]?.edits?.lists ?: entry.form.lists
        if ((entry.form.lists + shown).none { it in moved }) null else entry.id to shown - list
      }
      .toMap()
  }

  /** False when AniList didn't say it did. */
  private suspend fun setLists(token: String, names: List<String>): Boolean =
    try {
      aniList.setLists(token, names)
      true
    } catch (_: TokenRefused) {
      session.refused(token)
      false
    } catch (_: ChangeRefused) {
      false
    } catch (_: ApolloException) {
      false
    }

  private fun change(manga: Int, watching: Boolean = true, edit: () -> Unit): Job? {
    val token = session.token ?: return null
    // Unknown lists would look like an entry deleted elsewhere.
    if (collection == null) return null
    if (pending[manga] == null) {
      sending += manga
      if (watching) watched += manga
    }
    edit()
    show()
    return account.launch {
      learn(manga)
      show()
      sendAll(token, listOf(manga))
    }
  }

  /** A refusal waits in Settings: one message for each would be too many. */
  private fun changeAll(manga: Iterable<Int>, edit: () -> Unit): Job? {
    val token = session.token ?: return null
    if (collection == null || manga.none()) return null
    edit()
    show()
    return account.launch {
      sendAll(token, manga)
      val refused = manga.count { pending[it]?.refused == true }
      if (refused > 0)
        mutableProblems.tryEmit(
          if (refused == 1) "1 change couldn't be saved. Retry it in Settings."
          else "$refused changes couldn't be saved. Retry them in Settings."
        )
    }
  }

  private fun child() = scope + SupervisorJob(scope.coroutineContext[Job])

  private fun kept(manga: Int) = collection?.find(manga)

  /** A manga on no list is known from its own page. */
  private suspend fun learn(manga: Int) {
    if (pending[manga]?.add != true || kept(manga) != null || manga in added) return
    aniList.knownWork(manga)?.let { added[manga] = it }
  }

  private suspend fun fetch() {
    val token = session.token ?: return
    mutableState.value = state.value.run { copy(loading = lists.isEmpty(), refreshing = true) }
    if (session.viewer == null) {
      // A viewer that arrives opens the library itself.
      session.refresh().join()
      if (session.token != null && session.viewer == null) fail()
      return
    }
    // AniList's lists first: a change to an entry deleted elsewhere must not go out.
    if (turn.withLock { pull(token) }) sendAll(token, pending.all.keys)
  }

  /** False when AniList didn't answer. */
  private suspend fun pull(token: String): Boolean {
    val viewer = session.viewer ?: return false
    try {
      val lists = aniList.library(token, viewer.id)
      collection = lists
      refresh.done(now())
      // One that never got an answer: the names tell.
      pending.relisting?.let { if (it.from in lists.names) pending.relisting = null else pending.relisted() }
      show { it.copy(loading = false, refreshing = false, failed = false) }
      return true
    } catch (_: TokenRefused) {
      session.refused(token)
    } catch (error: ApolloException) {
      fail()
      if (pending.waits) later(error.wait())
    }
    return false
  }

  private fun fail() {
    mutableState.value = state.value.copy(loading = false, refreshing = false, failed = true)
  }

  /** Each in its own turn, so another change needn't wait for them all. */
  private suspend fun sendAll(token: String, manga: Iterable<Int>) {
    var moved = false
    // Until a deletion is settled, what goes out may be undone by its repair.
    val settled = pending.relisting == null || turn.withLock { pending.relisting == null || pull(token) }
    if (!settled) return unsent()
    for (id in manga) moved = (turn.withLock { send(token, id) } ?: return) || moved
    // An entry came or went: the lists on the device need a new answer.
    if (moved) turn.withLock { pull(token) }
  }

  /** True when an entry came or went; null when AniList takes no more for now. */
  private suspend fun send(token: String, id: Int): Boolean? {
    val change = pending[id]?.takeIf { !it.refused } ?: return false
    var moved = false
    try {
      moved = send(token, id, change)
      if (moved) refresh.outdated()
      // Changed again meanwhile: the new change is waiting its turn.
      if (pending[id] === change) pending.drop(id)
    } catch (_: TokenRefused) {
      session.refused(token)
      return null
    } catch (_: ChangeRefused) {
      // Changed again meanwhile: as above, the new change isn't the one refused.
      if (pending[id] === change)
        if (watched.remove(id)) {
          pending.discard(id)
          mutableProblems.tryEmit(
            if (change.remove) "Couldn't remove this from your list" else "Couldn't save your changes"
          )
          if (pending[id] != null) return send(token, id)
        } else pending.refuse(id)
    } catch (error: ApolloException) {
      unsent()
      later(error.wait())
      return null
    }
    watched -= id
    if (pending[id] == null) sending -= id
    show()
    return moved
  }

  private fun unsent() {
    watched.clear()
    sending.clear()
    show()
  }

  private suspend fun send(token: String, manga: Int, change: Pending): Boolean {
    val lists = collection ?: return false
    val entry = kept(manga)
    if (change.remove) {
      if (entry == null) {
        // It left already and the answer was lost, or it never got to AniList.
        change.before?.let { landed(manga, it.title, it.form, null) }
        return false
      }
      aniList.delete(token, entry.key ?: return false)
      collection = lists.with(manga, null)
      landed(manga, entry.work.title, entry.form, null)
      return true
    }
    if (entry == null && !change.add) return false
    fun changed(form: TrackingForm): Edits {
      val next = change.over(form, lists.names)
      return edits(form, next).let { if (change.resave) it.copy(lists = next.lists) else it }
    }
    // A date missing a part is only in `dated`, which tells when it is erased.
    val edits = if (entry == null) changed(TrackingForm()) else changed(entry.dated) + changed(entry.form)
    if (edits == Edits()) {
      // AniList had it already: an earlier answer was lost.
      if (entry != null && (change.before != null || change.add))
        landed(manga, entry.work.title, change.before?.form, entry.form)
      return false
    }
    val saved = aniList.save(token, manga, entry?.key, edits, lists.names)
    collection = lists.with(manga, saved)
    landed(manga, saved.work.title, entry?.form, saved.form)
    return entry == null
  }

  /** Sooner if the connection comes back: the app opens it again. */
  private fun later(wait: Duration) {
    wake?.cancel()
    wake = account.launch {
      delay(wait)
      refresh()
    }
  }

  private fun show(change: (LibraryState) -> LibraryState = { it }) {
    val lists = collection
    shelves = Shelves(lists?.let(::shown).orEmpty(), lists?.names.orEmpty())
    mutableState.value =
      change(state.value)
        .copy(
          lists = if (lists == null) emptyList() else shelves.lists,
          revision = state.value.revision + 1,
          scale = lists?.scale,
          names = lists?.names.orEmpty(),
          waiting =
            pending.all.filter { (manga, change) -> change.refused || manga !in sending }.map { (manga, change) ->
              val before = kept(manga)
              val title = (before?.work ?: added[manga])?.title.orEmpty()
              Waiting(manga, title, change.refused, change.says(before?.form, lists?.scale))
            },
        )
  }

  private fun shown(lists: Collection): List<Entry> {
    if (pending.all.isEmpty()) return lists.entries
    val seconds = now().epochSeconds.toInt()
    fun Pending.over(work: Work, form: TrackingForm, entry: Entry?) =
      Entry(
        work,
        over(form, lists.names),
        entry?.key,
        seconds,
        entry?.createdAt ?: seconds,
        over(entry?.dated ?: form, lists.names),
      )
    val listed =
      lists.entries.mapNotNull { entry ->
        val change = pending[entry.id] ?: return@mapNotNull entry
        if (change.remove) null else change.over(entry.work, entry.form, entry)
      }
    val new = pending.all.filter { (manga, change) -> change.add && lists.find(manga) == null }
    return listed + new.mapNotNull { (manga, change) -> added[manga]?.let { change.over(it, TrackingForm(), null) } }
  }
}
