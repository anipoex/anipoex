package com.anipoex.shared.library

import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.TokenRefused
import com.anipoex.shared.session.Session
import com.anipoex.shared.session.SessionState
import com.apollographql.apollo.exception.ApolloException
import kotlin.time.Clock
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

/** A list to open: [key] is a status, or `custom:` and the user's name for it. */
data class MangaList(val key: String, val title: String, val count: Int)

data class LibraryState(
  /** The six statuses, then the custom lists. Empty until something loads. */
  val lists: List<MangaList> = emptyList(),
  /** Nothing to show yet, and an answer on its way. */
  val loading: Boolean = false,
  val refreshing: Boolean = false,
  /** AniList didn't answer the last time; [lists] are the last known. */
  val failed: Boolean = false,
  /** Moves with every answer: the same counts can hold other manga. */
  val revision: Int = 0,
)

private val FRESH = 15.minutes

/** The signed-in user's manga. Only [genres] and [browse] may leave the main thread. */
interface Library {
  val state: StateFlow<LibraryState>

  fun refresh(): Job

  /** The app came to the front: asks again when the last answer is old. */
  fun opened(): Job?

  /** Each genre in the list, sorted. */
  fun genres(list: String): List<String>

  fun browse(list: String, search: String, genre: String?, options: ListOptions): List<MangaItem>

  /** On any list, whatever the filters hide. */
  fun find(manga: Int): MangaItem?
}

internal class AniListLibrary(
  private val aniList: AniList,
  private val session: Session,
  private val scope: CoroutineScope,
  private val now: () -> Instant = Clock.System::now,
) : Library {
  private val mutableState = MutableStateFlow(LibraryState(loading = session.token != null))
  override val state: StateFlow<LibraryState> = mutableState

  private var shelves = Shelves(emptyList())

  private var loaded: Instant? = null
  private var load: Job? = null

  init {
    scope.launch {
      session.state
        .map { (it is SessionState.SignedIn) to (it as? SessionState.SignedIn)?.viewer?.id }
        .distinctUntilChanged()
        .collectLatest { (signedIn, viewer) -> open(signedIn, viewer) }
    }
  }

  private suspend fun open(signedIn: Boolean, viewer: Int?) {
    load?.cancel()
    loaded = null
    show(Shelves(emptyList()), loading = signedIn)
    if (!signedIn) return
    viewer?.let { aniList.knownLibrary(it) }?.let { show(it) }
    refresh()
  }

  override fun refresh(): Job = load?.takeIf { it.isActive } ?: scope.launch { fetch() }.also { load = it }

  override fun opened(): Job? {
    val age = loaded?.let { now() - it }
    return if (age == null || age.absoluteValue > FRESH) refresh() else null
  }

  override fun genres(list: String): List<String> = shelves[list].flatMap { it.genres }.distinct().sorted()

  override fun browse(list: String, search: String, genre: String?, options: ListOptions): List<MangaItem> =
    shelves[list].browse(search, genre, options)

  override fun find(manga: Int): MangaItem? = shelves.find(manga)

  private suspend fun fetch() {
    val token = session.token ?: return
    mutableState.value = state.value.run { copy(loading = lists.isEmpty(), refreshing = true) }
    val viewer = session.viewer
    if (viewer == null) {
      // A viewer that arrives opens the library itself.
      session.refresh().join()
      if (session.token != null && session.viewer == null) fail()
      return
    }
    try {
      val answer = aniList.library(token, viewer.id)
      loaded = now()
      show(answer)
    } catch (_: TokenRefused) {
      session.refused(token)
    } catch (_: ApolloException) {
      fail()
    }
  }

  private fun fail() {
    mutableState.value = state.value.copy(loading = false, refreshing = false, failed = true)
  }

  private fun show(shelves: Shelves, loading: Boolean = false) {
    this.shelves = shelves
    mutableState.value = LibraryState(shelves.lists, loading, revision = state.value.revision + 1)
  }
}
