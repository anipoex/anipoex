package com.anipoex.shared.detail

import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.graphql.fragment.MangaPrequels
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.library.CardStats
import com.anipoex.shared.library.LibraryState
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.library.Publication
import com.anipoex.shared.library.Work
import com.anipoex.shared.library.item
import com.anipoex.shared.session.Session
import com.anipoex.shared.sources.BETWEEN_CHANGES
import com.anipoex.shared.sources.Kept
import com.anipoex.shared.sources.SourceStore
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.TrackingForm
import com.apollographql.apollo.exception.ApolloException
import kotlin.math.floor
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.FlowCollector
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.mapLatest
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.transform
import kotlinx.coroutines.withContext

/** How many sequels on a page is followed. It also ends a loop in the relations. */
private const val DEPTH = 3

/** What Home in each run, or a scan, may ask AniList for: the manga whose page was never opened. */
private const val ASKS = 3

/** What AniList says follows a manga. */
internal class Sequel(val work: Work, val start: Long?)

/** A sequel in the finished manga's own count: its first chapter there, its last and how many the sources have. */
internal class NextSeason(val work: Work, val from: Int, val to: Int, val count: Int)

/** The sequels the sources' chapters past [end] run into, the nearest first. [next] is null when it isn't known. */
internal suspend fun nextSeasons(
  first: Sequel?,
  end: Int,
  last: Int,
  next: suspend (Sequel) -> Sequel?,
): List<NextSeason> {
  val seasons = mutableListOf<NextSeason>()
  var sequel = first
  var from = end + 1
  while (sequel != null && seasons.size < DEPTH) {
    // While it runs, a total is AniList's guess or an old count.
    val work = sequel.work
    val total = work.chapters?.takeIf { it > 0 && work.publication == Publication.Finished }
    val to = if (total == null) maxOf(from - 1, last) else from + total - 1
    seasons += NextSeason(work, from, to, (minOf(to, last) - from + 1).coerceAtLeast(0))
    if (total == null || last <= to) break
    sequel = next(sequel)
    from = to + 1
  }
  return seasons
}

/** A sequel of the open manga: "21 chapters past ch. 81", or "Reading · c.5" once listed. */
data class SequelRow(val id: Int, val title: String, val cover: String?, val line: String, val spoken: String)

data class SequelCard(
  val heading: String,
  val rows: List<SequelRow>,
  /** The one that can be planned or hidden, if any. */
  val target: SequelRow?,
)

/** Those the user hid, in one row that brings them back. */
data class HiddenSequels(val ids: List<Int>, private val names: List<String>) {
  private val all
    get() = if (names.size == 1) names[0] else names.dropLast(1).joinToString() + " and ${names.last()}"

  val text
    get() = if (names.size == 1) names[0] else "${names.size} sequels"

  /** Under [text] when it only counts them. */
  val titles
    get() = names.joinToString(" · ").takeIf { names.size > 1 }

  val spoken
    get() = if (names.size == 1) "Hidden: $all" else "Hidden: $text: $all"

  val show
    get() = "Show $all"
}

/** Of the open [manga]; both null when nothing follows it. */
data class SequelState(val manga: Int? = null, val card: SequelCard? = null, val hidden: HiddenSequels? = null)

interface Sequels {
  val state: StateFlow<SequelState>

  /** Not suggested again, here or on Home, on any device. */
  fun hide(sequel: Int)

  fun show(sequels: List<Int>)
}

/** A sequel the user's sources already have, of a manga in their lists. */
data class SeasonCard(val manga: MangaItem, val after: Int, val afterTitle: String) {
  val caption
    get() = "after $afterTitle"
}

private fun chapters(count: Int) = "$count chapter${if (count == 1) "" else "s"}"

/** A hidden one leaves the card, unless it is [listed]. */
internal fun sequelCard(
  seasons: List<NextSeason>,
  listed: (Int) -> TrackingForm?,
  hidden: (Int) -> Boolean,
): SequelCard? {
  val shown = seasons.filter { listed(it.work.id) != null || !hidden(it.work.id) }.ifEmpty { return null }
  val rows = shown.map { it.row(listed(it.work.id), many = shown.size > 1) }
  val target = shown.indexOfFirst { listed(it.work.id) == null && it.count > 0 }
  val quiet = shown.size == 1 && target < 0 && listed(shown[0].work.id) == null
  val heading =
    when {
      shown.size > 1 -> "Continues in ${shown.size} entries"
      quiet -> "Sequel on AniList"
      else -> "Next season"
    }
  return SequelCard(heading, rows, rows.getOrNull(target))
}

private fun NextSeason.row(form: TrackingForm?, many: Boolean): SequelRow {
  val status = form?.status?.label
  val (line, said) =
    when {
      form != null && many -> "$status · ch. $from–$to" to listOf(status, "chapters $from to $to")
      form != null && form.progress > 0 -> "$status · c.${form.progress}" to listOf(status, "chapter ${form.progress}")
      form != null -> status.orEmpty() to listOf(status)
      count > 0 ->
        "${chapters(count)} past ch. ${from - 1}" to
          listOf("not on your list", work.publication?.label, "${chapters(count)} after chapter ${from - 1}")
      else -> "Not on your sources yet" to listOf("not on your list", "not on your sources yet")
    }
  val title = work.title.orEmpty()
  return SequelRow(work.id, title, work.cover, line, (listOf(title) + said.filterNotNull()).joinToString())
}

/** The last whole chapter the sources reach in the manga's own count, past its end too. */
private fun Kept.reach(manga: Int): Int {
  val judged = judged(manga)
  return counted(manga)
    .filter { (source, probe) -> probe.matched && !judged.excludes(source) }
    .values
    .maxOfOrNull { it.beyond ?: floor(it.latest).toInt() } ?: 0
}

/** A sequel the sources have that nobody told the user of. */
internal class SequelNotice(val sequel: Int, val title: String, val cover: String?, val body: String)

/** Of the manga a scan read. [ends] has the last chapter of those with a sequel: what is past it isn't theirs. */
internal class SequelNews(val notices: List<SequelNotice>, val ends: Map<Int, Int>)

/** Finds what follows a finished manga whose sources go on past its last chapter. */
@OptIn(ExperimentalCoroutinesApi::class)
internal class SourceSequels(
  private val aniList: AniList,
  private val session: Session,
  private val library: AniListLibrary,
  private val store: SourceStore,
  private val marks: SequelMarks,
  private val details: StateFlow<DetailState>,
  scope: CoroutineScope,
) : Sequels {
  /** A manga, where it ends and how far its sources go. */
  private data class Past(val manga: Int, val title: String, val start: Long?, val end: Int, val last: Int)

  private val open: Flow<Pair<Int?, List<NextSeason>>> =
    combine(details.map { it.manga?.id to it.loading }.distinctUntilChanged(), store.state) { (manga, loading), kept ->
        val season = manga?.let(kept::season)
        Triple(manga, season?.end?.let { Past(manga, "", season.start, it, kept.reach(manga)) }, loading)
      }
      .distinctUntilChanged()
      // The page on its way brings the first one.
      .mapLatest { (manga, past, loading) ->
        manga to past?.let { follow(it, if (loading) aniList::knownPrequels else ::ask) }.orEmpty()
      }

  override val state: StateFlow<SequelState> =
    combine(open, library.state, marks.changes) { (manga, seasons), _, _ ->
        val out = seasons.filter { marks.isHidden(it.work.id) && library.tracking(it.work.id) == null }
        SequelState(
          manga,
          sequelCard(seasons, library::tracking, marks::isHidden),
          if (out.isEmpty()) null else HiddenSequels(out.map { it.work.id }, out.map { it.work.title.orEmpty() }),
        )
      }
      .flowOn(Dispatchers.Default)
      .stateIn(scope, SharingStarted.WhileSubscribed(), SequelState())

  override fun hide(sequel: Int) = marks.hide(sequel)

  override fun show(sequels: List<Int>) = marks.show(sequels)

  /** By Home, in this run. */
  private val asked = mutableSetOf<Int>()

  /** For Home, one for each chain; null until the lists load. */
  val suggested: Flow<List<SeasonCard>?> =
    combine(library.state, store.state, marks.changes, details) { lists, _, _, _ -> lists }
      .conflate()
      .transform {
        suggest(it)
        // A scan changes the store with each answer.
        delay(BETWEEN_CHANGES)
      }
      .distinctUntilChanged()
      .flowOn(Dispatchers.Default)

  private suspend fun FlowCollector<List<SeasonCard>?>.suggest(lists: LibraryState) {
    if (lists.loading) return emit(null)
    store.loaded()
    val past = past()
    emit(past.suggest())
    val unknown = past.filter { it.manga !in asked && aniList.knownPrequels(it.manga) == null }.take(ASKS - asked.size)
    if (unknown.isEmpty()) return
    asked += unknown.map { it.manga }
    unknown.forEach { ask(it.manga) }
    emit(past.suggest())
  }

  private fun past(): List<Past> {
    val kept = store.state.value
    return library.entries(*ListStatus.entries.toTypedArray()).mapNotNull { entry ->
      val total = entry.work.chapters?.takeIf { it > 0 && entry.work.publication == Publication.Finished }
      val season = kept.season(entry.id)
      val end = season?.end ?: total ?: return@mapNotNull null
      val last = kept.reach(entry.id)
      if (last <= end) null else Past(entry.id, entry.work.title.orEmpty(), season?.start, end, last)
    }
  }

  private suspend fun List<Past>.suggest(): List<SeasonCard> =
    mapNotNull { past ->
        val season = follow(past, aniList::knownPrequels).find(::isOffered) ?: return@mapNotNull null
        val spoken = "${season.work.title}, new season after ${past.title}, ${chapters(season.count)}"
        val none = CardStats(null, null, null, false, null)
        val item =
          season.work.item(none, listed = false, art = null).copy(stats = null, unread = season.count, spoken = spoken)
        SeasonCard(item, past.manga, past.title)
      }
      .distinctBy { it.manga.id }

  private fun isOffered(season: NextSeason) =
    season.count > 0 && library.tracking(season.work.id) == null && !marks.isHidden(season.work.id)

  /** Of the [scanned] manga; it may [ask] AniList for a few it doesn't know. */
  suspend fun news(scanned: List<Int>, ask: Boolean): SequelNews =
    withContext(Dispatchers.Default) {
      var left = if (ask) ASKS else 0
      val notices = mutableListOf<SequelNotice>()
      val ends = mutableMapOf<Int, Int>()
      val read = scanned.toSet()
      for (past in past().filter { it.manga in read }) {
        val seasons = follow(past) { aniList.knownPrequels(it) ?: if (left-- > 0) ask(it) else null }
        if (seasons.isEmpty()) continue
        ends[past.manga] = past.end
        val next = seasons.find(::isOffered)?.takeIf { !marks.wasTold(it.work.id) } ?: continue
        val body = "New season of ${past.title} · ${chapters(next.count)}"
        notices += SequelNotice(next.work.id, next.work.title.orEmpty(), next.work.cover, body)
      }
      SequelNews(notices.distinctBy { it.sequel }, ends)
    }

  private suspend fun follow(past: Past, relations: suspend (Int) -> MangaPrequels?): List<NextSeason> =
    nextSeasons(relations(past.manga)?.sequel(past.start), past.end, past.last) {
      relations(it.work.id)?.sequel(it.start)
    }

  /** From then on, the cache has it. */
  private suspend fun ask(manga: Int): MangaPrequels? =
    try {
      session.ask { aniList.prequels(it, manga) }
    } catch (_: ApolloException) {
      null
    }
}
