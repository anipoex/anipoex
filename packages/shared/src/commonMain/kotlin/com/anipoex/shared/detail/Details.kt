package com.anipoex.shared.detail

import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.TokenRefused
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
  private val scope: CoroutineScope,
) : Details {
  private val mutableState = MutableStateFlow(DetailState())
  override val state: StateFlow<DetailState> = mutableState

  private var manga: Int? = null
  private var load: Job? = null

  override fun open(manga: Int) {
    if (manga == this.manga && state.value.run { loading || !failed && this.manga != null }) return
    this.manga = manga
    load(manga)
  }

  override fun retry(): Job? = manga?.let(::load)

  private fun load(manga: Int): Job {
    load?.cancel()
    mutableState.value = DetailState(library.work(manga)?.detail(), loading = true)
    return scope.launch { fetch(manga) }.also { load = it }
  }

  private suspend fun fetch(manga: Int) {
    val known = aniList.knownManga(manga)
    if (known != null) mutableState.value = DetailState(known, loading = true)
    val token = session.token
    val answer =
      try {
        token?.let { aniList.manga(it, manga) }
      } catch (_: TokenRefused) {
        session.refused(token!!)
        null
      } catch (_: ApolloException) {
        null
      }
    mutableState.value = DetailState(answer ?: state.value.manga, failed = answer == null && known == null)
  }

  override suspend fun readDates(manga: Int): ReadDates {
    val token = session.token ?: return ReadDates()
    val viewer = session.viewer ?: return ReadDates()
    val form = library.tracking(manga) ?: return ReadDates()
    val dated = form.startedAt != null && form.completedAt != null
    if (form.status == ListStatus.Completed || form.progress == 0 || dated) return ReadDates()
    val rereading = form.repeat > 0 || form.status == ListStatus.Rereading
    return try {
      aniList.readDates(token, viewer.id, manga, rereading)
    } catch (_: TokenRefused) {
      session.refused(token)
      ReadDates()
    } catch (_: ApolloException) {
      ReadDates()
    }
  }
}
