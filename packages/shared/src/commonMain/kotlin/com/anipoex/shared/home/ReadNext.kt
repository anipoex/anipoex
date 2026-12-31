package com.anipoex.shared.home

import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.graphql.fragment.MangaRecommendations
import com.anipoex.shared.anilist.graphql.type.MediaFormat
import com.anipoex.shared.community.stats
import com.anipoex.shared.detail.DetailState
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.library.Entry
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.library.Work
import com.anipoex.shared.library.item
import com.anipoex.shared.library.sortTitle
import com.anipoex.shared.library.work
import com.anipoex.shared.search.SearchParams
import com.anipoex.shared.search.SearchSort
import com.anipoex.shared.search.Span
import com.anipoex.shared.sources.normalized
import com.anipoex.shared.tracking.FuzzyDay
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.ScoreScale
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onStart
import kotlinx.coroutines.flow.stateIn

private const val PICKS = 10

/** How far down the read list a pick may come from. */
private const val CANDIDATES = 50

/** A manga read without a score counts like an 8/10. */
private const val UNSCORED = 0.8

data class ReadNextCard(val manga: MangaItem, /** "You gave X a 9 · 214 agree". */ val why: String) {
  val spoken: String
    get() = "${manga.spoken}, $why"
}

/** A manga AniList's readers recommend, with what the search filters and sorts by. */
internal class Suggested(
  val work: Work,
  val item: MangaItem,
  val format: MediaFormat?,
  val country: String?,
  val started: FuzzyDay?,
  val volumes: Int?,
  val trending: Int?,
  val popularity: Int?,
  val favourites: Int?,
  val score: Int?,
)

internal class Recommendation(val manga: Suggested, /** Net. */ val votes: Int)

/** A manga the user liked, whose recommendations count. */
internal data class Pick(
  val id: Int,
  val title: String,
  /** The user's when it is high, else 0. */
  val score: Double,
  val weight: Double,
)

internal class Suggestion(
  val manga: Suggested,
  /** Those of the pick that gives it the most. */
  val votes: Int,
  val because: Pick,
) {
  fun why(scale: ScoreScale?): String {
    val score = because.score.takeIf { it > 0 }?.let { scale?.label(it) }
    val why = score?.let { "You gave ${because.title} ${article(it)} $it" } ?: "Because you read ${because.title}"
    return "$why · $votes agree"
  }
}

/** "an 8", "an 85", "an 11": said with a vowel first. */
private fun article(score: String) = if (score.startsWith("8") || score == "11" || score == "18") "an" else "a"

/** The best scored first, then those read last. A low score leaves one out. */
internal fun picks(entries: List<Entry>, scale: ScoreScale?): List<Pick> =
  entries
    .filter {
      it.form.progress > 0 &&
        it.form.status in listOf(ListStatus.Reading, ListStatus.Rereading, ListStatus.Completed) &&
        (it.score(scale) == 0.0 || it.score(scale) * 10 >= scale!!.max * 8)
    }
    .sortedWith(compareByDescending<Entry> { it.score(scale) }.thenByDescending { it.updatedAt ?: 0 })
    .take(CANDIDATES)
    .map { entry ->
      val score = entry.score(scale)
      Pick(entry.id, entry.work.title.orEmpty(), score, if (score > 0) score / scale!!.max else UNSCORED)
    }

/** Without the scale it can't be read. */
private fun Entry.score(scale: ScoreScale?) = if (scale == null) 0.0 else form.score

/** Adds up the weighted votes of a manga that several picks bring. */
internal fun suggestions(known: List<Pair<Pick, List<Recommendation>>>): List<Suggestion> =
  known
    .flatMap { (pick, all) -> all.map { Triple(it, pick, it.votes * pick.weight) } }
    .groupBy { it.first.manga.work.id }
    .values
    .sortedWith(
      compareByDescending<List<Triple<Recommendation, Pick, Double>>> { votes -> votes.sumOf { it.third } }
        .thenByDescending { it.first().first.manga.score ?: 0 }
        .thenBy { it.first().first.manga.work.id }
    )
    .map { votes ->
      val (best, pick) = votes.maxBy { it.third }
      Suggestion(best.manga, best.votes, pick)
    }

/** Those worth suggesting: neither listed, adult, a novel nor voted down. */
internal fun MangaRecommendations.read(): List<Recommendation> =
  recommendations?.nodes.orEmpty().mapNotNull { node ->
    val manga = node?.mediaRecommendation ?: return@mapNotNull null
    val votes = node.rating ?: 0
    val out = manga.mediaListEntry != null || manga.isAdult == true || manga.format == MediaFormat.NOVEL
    if (votes <= 0 || out) return@mapNotNull null
    val work = manga.mangaWork.work()
    val figures = manga.mangaFigures
    Recommendation(
      Suggested(
        work,
        work.item(figures.stats(), listed = false, manga.mangaWork.coverImage?.extraLarge),
        manga.format,
        manga.countryOfOrigin?.toString(),
        manga.startDate?.dateParts?.run { FuzzyDay(year, month, day) },
        manga.volumes,
        manga.trending,
        figures.popularity,
        manga.favourites,
        figures.weightedScore,
      ),
      votes,
    )
  }

/** What to read after what the user liked, from the pages this device opened. Nothing is asked for. */
internal class ReadNext(
  private val aniList: AniList,
  private val library: AniListLibrary,
  details: StateFlow<DetailState>,
  scope: CoroutineScope,
) {
  /** Null for a page never opened. */
  private val known = mutableMapOf<Int, List<Recommendation>?>()

  /** Null until the lists load. */
  val suggestions: StateFlow<List<Suggestion>?> =
    combine(library.state, details.filter { !it.loading }.map { it.manga }) { lists, page -> lists to page?.id }
      .conflate()
      .map { (lists, page) -> if (lists.loading) null else find(lists.scale, page) }
      // Meanwhile, the account may be another.
      .onStart { known.clear() }
      .flowOn(Dispatchers.Default)
      .stateIn(scope, SharingStarted.WhileSubscribed(replayExpirationMillis = 0), null)

  /** [page] just came from AniList, maybe with others. */
  private suspend fun find(scale: ScoreScale?, page: Int?): List<Suggestion> {
    page?.let(known::remove)
    val picks = picks(library.entries(ListStatus.Reading, ListStatus.Rereading, ListStatus.Completed), scale)
    // Another account's say which are in its lists.
    if (picks.isEmpty()) known.clear()
    val used = mutableListOf<Pair<Pick, List<Recommendation>>>()
    for (pick in picks) {
      if (used.size == PICKS) break
      if (pick.id !in known) known[pick.id] = aniList.knownRecommendations(pick.id)
      val all = known[pick.id] ?: continue
      used += pick to all.filter { library.tracking(it.manga.work.id) == null }
    }
    return suggestions(used)
  }
}

/** Filtered and sorted here as AniList's search would; relevance and ties keep the ranking. */
internal fun List<Suggested>.narrowed(by: SearchParams): List<Suggested> {
  val text = normalized(by.text)
  val shown = filter {
    val year = it.started?.year
    (by.genre == null || by.genre in it.work.genres) &&
      (by.format == null || it.format == by.format.raw) &&
      (by.status == null || it.work.publication == by.status) &&
      (by.country == null || it.country == by.country.code) &&
      (by.year == null || year == by.year) &&
      year.within(by.years) &&
      it.work.chapters.within(by.chapters) &&
      it.volumes.within(by.volumes) &&
      (text.isEmpty() || it.work.names.any { name -> text in normalized(name) })
  }
  return when (by.order) {
    SearchSort.Relevance -> shown
    SearchSort.Title -> shown.sortedBy { sortTitle(it.work.romaji ?: it.work.title.orEmpty()) }
    SearchSort.Popularity -> shown.sortedByDescending { it.popularity ?: -1 }
    // What its card shows; AniList's own order goes by the average.
    SearchSort.Score -> shown.sortedByDescending { it.score ?: -1 }
    SearchSort.Trending -> shown.sortedByDescending { it.trending ?: -1 }
    SearchSort.Favorites -> shown.sortedByDescending { it.favourites ?: -1 }
    SearchSort.Added -> shown.sortedByDescending { it.work.id }
    SearchSort.Released -> shown.sortedByDescending { it.started?.run { ordered } ?: -1 }
  }
}

private val FuzzyDay.ordered
  get() = (year ?: 0) * 10_000 + (month ?: 0) * 100 + (day ?: 0)

/** AniList leaves out a manga without the value too. */
private fun Int?.within(span: Span?) =
  span == null || this != null && this >= (span.min ?: this) && this <= (span.max ?: this)
