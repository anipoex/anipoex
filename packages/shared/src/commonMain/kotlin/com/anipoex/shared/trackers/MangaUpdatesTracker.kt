package com.anipoex.shared.trackers

import com.anipoex.shared.community.Paged
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.session.Session
import com.anipoex.shared.session.SessionState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

private data class SignIn(val busy: Boolean = false, val problem: String? = null)

/** In words that never repeat what was typed. */
private fun SiteProblem.ofSignIn() =
  when (kind) {
    SiteProblem.Kind.Auth -> "Wrong username or password"
    SiteProblem.Kind.Busy -> "$SITE is busy. Try again in a minute"
    SiteProblem.Kind.Offline -> "Couldn't reach $SITE"
    else -> "Couldn't sign in. Try again later"
  }

internal class MangaUpdatesTracker(
  private val site: MangaUpdates,
  private val account: SiteAccount,
  private val links: TrackerLinks,
  private val sends: Sends,
  private val library: AniListLibrary,
  private val session: Session,
  private val scope: CoroutineScope,
) : Tracker {
  val sender = Sender(site, account, links, sends, library, scope)
  private val linker = Linker(site, account, links, sends, sender, library, scope)
  private val signIn = MutableStateFlow(SignIn())

  override val state: StateFlow<SiteState> =
    combine(
        combine(account.state, signIn, ::Pair),
        links.changes,
        sends.waiting,
        sends.sent,
        sender.sending,
      ) { (account, signIn), _, waiting, sent, sending ->
        SiteState(account, signIn.busy, signIn.problem, links.all, waiting, sent, sending)
      }
      .stateIn(
        scope,
        SharingStarted.Eagerly,
        SiteState(account.state.value, series = links.all, waiting = sends.waiting.value, sent = sends.sent.value),
      )

  private val mutableSearch = MutableStateFlow<LinkSearch?>(null)
  override val search: StateFlow<LinkSearch?> = mutableSearch
  override val choice: StateFlow<LinkChoice?> = linker.choice
  override val linked: Flow<Linked> = linker.linked

  /** The last one asked for: another, or a closed form, leaves it with nothing to do. */
  private var entering: Job? = null
  private var finding: Job? = null

  /** The last one found. */
  private var page = 0

  init {
    scope.launch { session.left.collect { signOut() } }
    scope.launch {
      session.state.collect { state ->
        val viewer = (state as? SessionState.SignedIn)?.viewer ?: return@collect
        // Nobody else's saves may go to this list.
        if (account.state.value.user.let { it != null && it.viewer != viewer.id }) signOut()
      }
    }
    scope.launch { linker.linked.collect { if (it.manga == search.value?.manga) closeSearch() } }
  }

  override fun signIn(name: String, password: String) {
    signIn.value = SignIn(busy = true)
    lateinit var job: Job
    job = scope.launch {
      val problem =
        try {
          enter(site.signIn(name.trim(), password)) { entering === job }
        } catch (problem: SiteProblem) {
          problem.ofSignIn()
        }
      if (entering === job) signIn.value = SignIn(problem = problem)
    }
    entering = job
  }

  /** Why it can't be kept, if so. */
  private fun enter(signed: Signed, wanted: () -> Boolean): String? {
    val viewer = session.viewer
    val before = account.state.value.user?.name
    val problem = if (viewer == null) "Couldn't sign in. Try again later" else "This device couldn't save the sign-in."
    if (!wanted() || viewer == null || !account.enter(SiteUser(signed.name, viewer.id), signed.token)) {
      end(signed.token)
      return problem
    }
    // What waits since the last session goes to that account's list, or nowhere.
    if (!signed.name.equals(before, ignoreCase = true)) sends.forget()
    return null
  }

  override fun stopSignIn() {
    entering = null
    signIn.value = SignIn()
  }

  override fun signOut() {
    stopSignIn()
    val token = account.state.value.token
    account.leave()
    sends.forget()
    token?.let(::end)
  }

  /** It is over here whether the site answers or not. */
  private fun end(token: String) {
    scope.launch {
      try {
        site.signOut(token)
      } catch (_: SiteProblem) {}
    }
  }

  override fun openSearch(manga: Int, title: String) {
    linker.close()
    mutableSearch.value = LinkSearch(manga, links[manga])
    find(title)
  }

  override fun find(text: String) {
    val open = search.value ?: return
    finding?.cancel()
    mutableSearch.value = LinkSearch(open.manga, open.linked, text.trim())
    if (text.isNotBlank()) more()
  }

  override fun more(tapped: Boolean) {
    val open = search.value ?: return
    val found = open.found
    if (found.loading || found.ended || found.failed && !tapped) return
    if (found.items.isEmpty()) page = 0
    mutableSearch.value = open.copy(found = found.copy(loading = true, failed = false), busy = false)
    finding = scope.launch {
      try {
        var next: SeriesPage
        var items: List<Series>
        do {
          next = site.search(open.text, page + 1)
          page++
          items = (found.items + next.series).distinctBy { it.id }
        } while (items.size == found.items.size && next.more)
        mutableSearch.value = open.copy(found = Paged(items, ended = !next.more))
      } catch (problem: SiteProblem) {
        val busy = problem.kind == SiteProblem.Kind.Busy
        mutableSearch.value = open.copy(found = Paged(found.items, failed = true), busy = busy)
      }
    }
  }

  override fun closeSearch() {
    finding?.cancel()
    mutableSearch.value = null
  }

  override fun pick(series: Series) {
    search.value?.let { linker.choose(it.manga, series.id, series.title) }
  }

  override fun choose(manga: Int, title: String) {
    links[manga]?.let { linker.choose(manga, it, title) }
  }

  override fun keep(mine: Boolean) = linker.keep(mine)

  override fun closeChoice() = linker.close()

  override fun unlink(manga: Int, remove: Boolean) {
    val series = links[manga] ?: return
    linker.close()
    links.unlink(manga)
    sends.forget(manga)
    // After that, so it also removes one never compared.
    if (remove) sends.queue(manga, remove = true, title = library.work(manga)?.title, series = series)
  }

  override fun sendNow(manga: Int) {
    linker.close()
    sender.now(manga)
  }

  override fun removalNote(manga: Set<Int>) =
    when {
      !sends.leaves(manga) -> null
      manga.size == 1 -> "It also leaves your $SITE list; your rating there stays."
      else -> "Linked ones also leave your $SITE list; your ratings there stay."
    }
}
