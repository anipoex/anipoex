package com.anipoex.shared.detail

import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.session.Session
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.ReadDates
import com.apollographql.apollo.exception.ApolloException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

data class DetailState(
  /** Null while nothing is known of it. It can lack its synopsis and author while [loading]. */
  val manga: MangaDetail? = null,
  val loading: Boolean = false,
  /** AniList didn't answer, and the page was never loaded before. */
  val failed: Boolean = false,
)

/** The page of the manga that is open. Call it from the main thread. */
interface Details {
  val state: StateFlow<DetailState>

  fun open(manga: Int)

  fun retry(): Job?

  /** For a Completed set long after the last chapter; empty when AniList can't say. */
  suspend fun readDates(manga: Int): ReadDates
}

internal class AniListDetails(
  private val aniList: AniList,
  private val session: Session,
  private val library: AniListLibrary,
  private val keepSeason: suspend (Int, Chain) -> Unit,
  private val scope: CoroutineScope,
  /** Its page was asked for, also when it is the one already loaded. */
  private val onOpened: (Int) -> Unit = {},
  /** Told when AniList has the manga in the user's lists. */
  private val onListed: (Int) -> Unit = {},
) : Details {
  private val mutableState = MutableStateFlow(DetailState())
  override val state: StateFlow<DetailState> = mutableState

  private var manga: Int? = null
  private var load: Job? = null

  override fun open(manga: Int) {
    onOpened(manga)
    if (manga == this.manga && state.value.run { loading || !failed && this.manga != null }) return
    this.manga = manga
    load(manga)
  }

  override fun retry(): Job? = manga?.let(::load)

  private fun load(manga: Int): Job {
    load?.cancel()
    val shown = state.value.manga?.takeIf { it.id == manga }
    mutableState.value = DetailState(shown ?: library.work(manga)?.detail(), loading = true)
    return scope.launch { fetch(manga) }.also { load = it }
  }

  private suspend fun fetch(manga: Int) {
    val known = aniList.knownManga(manga)
    if (known != null) mutableState.value = DetailState(known, loading = true)
    val answer =
      try {
        session.ask { aniList.manga(it, manga) }
      } catch (_: ApolloException) {
        null
      }
    mutableState.value = DetailState(answer?.detail() ?: state.value.manga, failed = answer == null && known == null)
    if (answer == null) return
    if (answer.mediaListEntry != null) onListed(manga)
    try {
      // One question for all: signed out halfway, it would look like there were no more.
      session.ask { token -> chain(answer) { aniList.prequels(token, it) } }?.let { keepSeason(manga, it) }
    } catch (_: ApolloException) {
      // What is stored stays, and the next visit asks again.
    }
  }

  override suspend fun readDates(manga: Int): ReadDates {
    val viewer = session.viewer ?: return ReadDates()
    val form = library.tracking(manga) ?: return ReadDates()
    val dated = form.startedAt != null && form.completedAt != null
    if (form.status == ListStatus.Completed || form.progress == 0 || dated) return ReadDates()
    val rereading = form.repeat > 0 || form.status == ListStatus.Rereading
    return try {
      session.ask { aniList.readDates(it, viewer.id, manga, rereading) } ?: ReadDates()
    } catch (_: ApolloException) {
      ReadDates()
    }
  }
}
