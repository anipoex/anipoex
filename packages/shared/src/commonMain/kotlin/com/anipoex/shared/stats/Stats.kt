package com.anipoex.shared.stats

import com.anipoex.shared.Saved
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.wait
import com.anipoex.shared.community.limited
import com.anipoex.shared.home.DAYS
import com.anipoex.shared.home.ReadingLog
import com.anipoex.shared.home.Readings
import com.anipoex.shared.home.STATS_DAYS
import com.anipoex.shared.home.card
import com.anipoex.shared.home.streak
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.library.Entry
import com.anipoex.shared.library.LibraryState
import com.anipoex.shared.session.Session
import com.anipoex.shared.session.SessionState
import com.anipoex.shared.sources.Tone
import com.anipoex.shared.timeAgo
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.localDay
import com.anipoex.shared.tracking.number
import com.apollographql.apollo.exception.ApolloException
import kotlin.math.roundToInt
import kotlin.time.Clock
import kotlin.time.Duration
import kotlin.time.Duration.Companion.hours
import kotlin.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** [part] is of the first one's, for its bar; [share], of every chapter read. */
data class GenreShare(val name: String, val chapters: String, val part: Double, val share: String?, val spoken: String)

data class RecentRow(
  val manga: Int,
  val title: String,
  val cover: String?,
  val detail: String,
  val status: ListStatus,
  val spoken: String,
) {
  /** Null is the app's own color. */
  val tone
    get() =
      when (status) {
        ListStatus.Reading, ListStatus.Rereading -> null
        ListStatus.Completed -> Tone.Good
        ListStatus.Planning -> Tone.Info
        ListStatus.Paused -> Tone.Warning
        ListStatus.Dropped -> Tone.Neutral
      }
}

/** What is null is on its way, unless it [failed]. */
data class StatsState(
  val period: Period = Period.Week,
  val stats: PeriodStats? = null,
  val genres: List<GenreShare>? = null,
  val recent: List<RecentRow>? = null,
  val failed: Boolean = false,
  /** The library behind [recent] couldn't load, and nothing of it is known. */
  val listFailed: Boolean = false,
  /** The viewer's own statistics on AniList, whose names are only letters and digits. */
  val page: String? = null,
) {
  /** Said above old figures, which look like today's. What is missing says it by itself. */
  val notice: String?
    get() = if (failed && stats != null && genres != null) "Couldn't update your stats" else null
}

/** Call it from the main thread. */
interface Stats {
  val state: StateFlow<StatsState>

  /** The streak, for the row that opens them; empty while unknown. */
  val label: StateFlow<String>

  /** They came to the front: asks for what is missing or old. */
  fun opened()

  /** Asks now for what failed. */
  fun retry()

  fun show(period: Period)
}

/** The genres most read, of all time. [total] is null when AniList has no statistics. */
@Serializable internal data class GenreLog(val user: Int, val at: Long, val total: Int?, val list: List<GenreRead>)

@Serializable internal data class GenreRead(val name: String, val chapters: Int)

private const val GENRES = "reading-genres"

/** They barely move. */
private val GENRES_FRESH = 12.hours
private const val RECENT = 5
private const val DAY = 86_400

internal fun ReadingLog.tallies(): Map<Long, Tally> =
  reads.groupBy { localDay(it.at).number }.mapValues { (_, reads) ->
    Tally(reads.sumOf { it.chapters }, reads.count { it.chapters == 0 })
  }

/** Null while its days, and those before them, aren't all here. */
internal fun ReadingLog.stats(now: Long, period: Period): PeriodStats? {
  val today = localDay(now).number
  // The day it starts in may have an earlier read.
  fun has(days: Int) = localDay(from).number < today - days + 1
  if (!has(period.days * 2)) return null
  val tallies = tallies()
  val streak = streak(reads, now, from)
  val best = if (has(STATS_DAYS)) maxOf(longestRun(tallies.keys), streak.days) else null
  val card = card(now)
  return periodStats(
    tallies, today, period,
    Kpi(
      KpiKind.Streak, streak.label.substringBefore(" "),
      "${streak.label}${best?.let { ", best $it" }.orEmpty()}. ${card.spokenDays}",
      streak.label.substringAfter(" "), note = best?.let { "Best $it" }, strip = card.days,
    ),
  )
}

internal fun GenreLog.shares(): List<GenreShare> {
  val top = list.maxOfOrNull { it.chapters }?.takeIf { it > 0 } ?: 1
  return list.map { (name, count) ->
    val share = total?.takeIf { it > 0 }?.let { "${(count * 100.0 / it).roundToInt()}% of chapters" }
    GenreShare(
      name, "${grouped(count)} ch", count.toDouble() / top, share,
      "$name: ${chapters(count)}${share?.let { ", $it" }.orEmpty()}",
    )
  }
}

/** The day alone once it is a day old. */
internal fun updated(at: Long, now: Instant): Pair<String, String> {
  if (now.epochSeconds - at < DAY) return timeAgo(at, now).run { short to spoken }
  val day = localDay(at)
  val label = if (localDay(now.epochSeconds).number - day.number == 1L) "Yesterday" else day.short
  return label to label
}

internal fun List<Entry>.recent(now: Instant): List<RecentRow> =
  sortedByDescending { it.updatedAt ?: 0 }.take(RECENT).mapNotNull { entry ->
    val status = entry.form.status ?: return@mapNotNull null
    val title = entry.work.title.orEmpty()
    val at = entry.updatedAt?.let { updated(it.toLong(), now) }
    val read = entry.form.progress.takeIf { it > 0 }
    RecentRow(
      entry.id, title, entry.work.cover, listOfNotNull(read?.let { "Ch. $it" }, at?.first).joinToString(" · "),
      status, listOfNotNull(title, status.label, read?.let { "chapter $it" }, at?.second).joinToString(),
    )
  }

internal class AniListStats(
  private val aniList: AniList,
  private val session: Session,
  private val library: AniListLibrary,
  private val readings: Readings,
  private val saved: Saved,
  private val scope: CoroutineScope,
  private val now: () -> Instant = Clock.System::now,
) : Stats {
  private val period = MutableStateFlow(Period.Week)
  private val genres = MutableStateFlow(known())
  private val failed = MutableStateFlow(false)

  /** When they were last opened: what goes by days follows it. */
  private val moment = MutableStateFlow(now())
  private var load: Job? = null

  private class Asked(val log: ReadingLog?, val genres: GenreLog?, val failed: Boolean)

  private val asked =
    combine(readings.state, genres, failed, session.state) { log, genres, failed, _ ->
      val viewer = session.viewer?.id
      Asked(log?.takeIf { it.user == viewer }, genres?.takeIf { it.user == viewer }, failed)
    }

  override val state: StateFlow<StatsState> =
    combine(period, asked, library.state, moment) { period, asked, lists, now ->
        StatsState(
          period,
          asked.log?.stats(now.epochSeconds, period),
          asked.genres?.shares(),
          recent(lists, now),
          asked.failed,
          lists.unknown,
          page = session.viewer?.name?.let { "https://anilist.co/user/$it/stats/manga/overview" },
        )
      }
      .flowOn(Dispatchers.Default)
      .stateIn(scope, SharingStarted.WhileSubscribed(), StatsState())

  override val label: StateFlow<String> =
    combine(asked, moment) { asked, _ ->
        // Not [moment]: Settings shows it without opening the page.
        asked.log?.run { streak(reads, now().epochSeconds, from).label }.orEmpty()
      }
      .stateIn(scope, SharingStarted.WhileSubscribed(), "")

  private fun recent(lists: LibraryState, now: Instant): List<RecentRow>? =
    if (lists.loading || lists.unknown) null else library.entries(*ListStatus.entries.toTypedArray()).recent(now)

  private val LibraryState.unknown
    get() = failed && lists.isEmpty()

  override fun show(period: Period) {
    this.period.value = period
  }

  override fun opened() {
    moment.value = now()
    ask()
  }

  override fun retry() {
    if (library.state.value.unknown) library.refresh()
    ask()
  }

  private fun ask() {
    // While AniList's own wait lasts too.
    if (load?.isActive == true) return
    load =
      scope.launch {
        while (true) {
          failed.value = false
          val wait = fetch() ?: return@launch
          failed.value = true
          delay(wait)
        }
      }
  }

  /** How long to wait before asking again; null when done, or not to. */
  private suspend fun fetch(): Duration? {
    if (session.viewer == null) session.refresh().join()
    val viewer = session.viewer?.id
    if (viewer == null) {
      failed.value = session.token != null
      return null
    }
    try {
      session.ask { token ->
        readings.refresh(token, viewer, STATS_DAYS + 1)
        genres(token, viewer)
      }
    } catch (error: ApolloException) {
      if (error.limited) return error.wait()
      failed.value = true
    }
    return null
  }

  private suspend fun genres(token: String, viewer: Int) {
    val now = now()
    val had = genres.value
    val fresh = had?.user == viewer && now - Instant.fromEpochSeconds(had.at) in Duration.ZERO..<GENRES_FRESH
    if (fresh) return
    val (total, list) = aniList.genresRead(token, viewer)
    val log = GenreLog(viewer, now.epochSeconds, total, list)
    saved.write(GENRES, Json.encodeToString(log))
    genres.value = log
  }

  private fun known(): GenreLog? =
    try {
      saved.read(GENRES)?.let { Json.decodeFromString<GenreLog>(it) }
    } catch (_: IllegalArgumentException) {
      null
    }
}
