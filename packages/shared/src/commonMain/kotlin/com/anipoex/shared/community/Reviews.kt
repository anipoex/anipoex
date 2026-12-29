package com.anipoex.shared.community

import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.graphql.fragment.MangaReview
import com.anipoex.shared.detail.DetailState
import com.anipoex.shared.detail.Details
import com.anipoex.shared.session.Session
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

/** How many come with the manga: fewer means there are no more. */
internal const val PREVIEW = 3

data class Review(
  val id: Int,
  val author: String,
  val avatar: String?,
  /** The author's, out of 100. */
  val score: Int?,
  /** Readers who found it helpful. */
  val votes: Int,
  val summary: String,
  /** All of it, on AniList. */
  val url: String,
) {
  val band: Band?
    get() = score?.let(Band::of)

  /** The row as one sentence, for a screen reader. */
  val spoken: String
    get() {
      val stop = if (summary.lastOrNull() in SENTENCE_ENDS) "" else "."
      return "$summary$stop By $author${score?.let { ", scored $it out of 100" }.orEmpty()}, $votes found it helpful"
    }
}

private val SENTENCE_ENDS = setOf('.', '!', '?', '…')

/** Null without a link to open. */
internal fun MangaReview.review(): Review? =
  siteUrl?.let {
    Review(id, user?.name ?: "Someone", user?.avatar?.medium, score, rating ?: 0, summary?.trim().orEmpty(), it)
  }

/** All the reviews of a manga, on AniList. */
fun reviewsUrl(manga: Int) = "https://anilist.co/manga/$manga/reviews"

/** The reviews of the open manga, most helpful first. Call it from the main thread. */
interface Reviews {
  val state: StateFlow<Paged<Review>>

  /** Asks for the next page: when the end shows, or when its button is [tapped]. */
  fun more(tapped: Boolean = false)
}

internal class AniListReviews(
  private val aniList: AniList,
  private val session: Session,
  private val details: Details,
  private val scope: CoroutineScope,
  private val pace: Pace = Pace(),
) : Reviews {
  private val mutableState = MutableStateFlow(Paged<Review>())
  override val state: StateFlow<Paged<Review>> = mutableState

  private var manga: Int? = null
  private var preview: List<Review>? = null
  private var pages: Pager<Review>? = null

  init {
    scope.launch { details.state.collect(::follow) }
  }

  private fun follow(detail: DetailState) {
    val open = detail.manga
    if (open?.id != manga) {
      pages?.cancel()
      pages = null
      preview = null
      manga = open?.id
    }
    val first = open?.reviews
    // Told already, and maybe read further since.
    if (first != null && first == preview) return
    preview = first
    if (open == null || first == null) {
      mutableState.value = Paged(loading = detail.loading, failed = detail.failed)
      return
    }
    pages?.cancel()
    val start = Paged(first, ended = first.size < PREVIEW)
    mutableState.value = start
    pages =
      Pager(session, scope, pace, start, id = Review::id, show = { mutableState.value = it }) { token, page ->
        aniList.reviews(token, open.id, page)
      }
  }

  override fun more(tapped: Boolean) {
    val pages = pages
    if (pages != null) pages.more(tapped) else if (tapped) details.retry()
  }
}
