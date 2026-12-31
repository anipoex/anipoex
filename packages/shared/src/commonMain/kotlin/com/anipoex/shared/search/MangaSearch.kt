package com.anipoex.shared.search

import com.anipoex.shared.Saved
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.community.Pace
import com.anipoex.shared.community.Paged
import com.anipoex.shared.community.Pager
import com.anipoex.shared.home.Suggested
import com.anipoex.shared.home.narrowed
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.session.Session
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

data class SearchState(
  /** Null while no search is open. */
  val params: SearchParams? = null,
  val found: Paged<MangaItem> = Paged(),
)

/** AniList's whole catalog. Typing asks nothing: only these do. Call it from the main thread. */
interface MangaSearch {
  val state: StateFlow<SearchState>

  /** What was submitted before, newest first. */
  val recent: StateFlow<List<String>>

  /** The same search again keeps what it found, unless it found nothing for lack of an answer. */
  fun open(params: SearchParams)

  /** Another text for the open search, whose filters stay. */
  fun submit(text: String)

  /** Asks for the next page: when the end shows, or when its button is [tapped]. */
  fun more(tapped: Boolean = false)

  fun close()

  /** The recent ones that hold the [draft]; none while it is empty. */
  fun matching(draft: String): List<String>

  fun forget()
}

internal class AniListSearch(
  private val aniList: AniList,
  private val session: Session,
  saved: Saved,
  private val scope: CoroutineScope,
  /** What [SearchParams.recommended] looks through; null until it is worked out. */
  private val suggested: Flow<List<Suggested>?>,
  /** Told which of the found manga AniList has in the user's lists. */
  private val onListed: (List<Int>) -> Unit = {},
) : MangaSearch {
  private val mutableState = MutableStateFlow(SearchState())
  override val state: StateFlow<SearchState> = mutableState

  private val history = History(saved)
  override val recent = history.state

  private val pace = Pace()
  private var pages: Pager<MangaItem>? = null
  private var forYou: Job? = null
  private var account: String? = null

  init {
    scope.launch { session.state.collect { if (session.token != account) close() } }
  }

  override fun open(params: SearchParams) {
    val unanswered = state.value.found.run { items.isEmpty() && (failed || paused) }
    if (params == state.value.params && !unanswered) return
    stop()
    account = session.token
    val show = { found: Paged<MangaItem> -> mutableState.value = SearchState(params, found) }
    if (params.recommended) {
      show(Paged(loading = true))
      forYou = scope.launch {
        val found = suggested.filterNotNull().first().narrowed(params)
        show(Paged(found.map { it.item }, ended = true))
      }
      return
    }
    pages =
      Pager(session, scope, pace, id = MangaItem::id, show = show) { token, page ->
        aniList.search(token, params, page).also { found -> onListed(found.items.filter { it.listed }.map { it.id }) }
      }
    // As if tapped: the budget is for scrolling.
    more(tapped = true)
  }

  override fun submit(text: String) {
    history.remember(text)
    open((state.value.params ?: SearchParams()).copy(text = text.trim()))
  }

  override fun more(tapped: Boolean) {
    pages?.more(tapped)
  }

  override fun close() {
    stop()
    mutableState.value = SearchState()
  }

  private fun stop() {
    pages?.cancel()
    pages = null
    forYou?.cancel()
  }

  override fun matching(draft: String) = history.matching(draft)

  override fun forget() = history.clear()
}
