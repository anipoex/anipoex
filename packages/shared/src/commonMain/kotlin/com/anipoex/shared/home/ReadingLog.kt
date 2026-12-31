package com.anipoex.shared.home

import com.anipoex.shared.tracking.localDay
import com.anipoex.shared.tracking.number
import kotlin.time.Duration.Companion.days
import kotlinx.serialization.Serializable

/** On the card, today too. */
internal const val DAYS = 14

/** A month and the one before, for Stats. */
internal const val STATS_DAYS = 56
private val DAY = 1.days.inWholeSeconds

/** How far back a streak is looked for past the card's days, and in how many more pages. */
private val LOOKBACK = 365 * DAY
private const val MAX_PAGES = 10

/** AniList adds a quick next read to the last activity, so that one is asked for again. */
private val OVERLAP = DAY
private const val NEWEST = Int.MAX_VALUE.toLong()

/** A read on AniList. The [id] is its activity's. */
@Serializable internal data class LoggedRead(val id: Int, val at: Long, val chapters: Int)

/** The viewer's reads as AniList logs them. The times are in seconds. */
@Serializable
internal data class ReadingLog(
  val user: Int,
  /** Every read after it is here. */
  val from: Long,
  /** Of the newest activity seen: the next question starts near it. */
  val to: Long,
  val reads: List<LoggedRead>,
  /** When the newest were last asked for. */
  val at: Long = 0,
) {
  fun reaches(days: Int, now: Long) = from <= now - days * DAY
}

/** A list activity; [read] is null for one that isn't a read, such as a manga planned. */
internal class Logged(val at: Long, val read: LoggedRead?)

private val RANGE = Regex("""(\d+)\s*-\s*(\d+)""")

/** "40 - 46" is 7 and "46" is 1. AniList joins reads into one range, so it is only near. */
internal fun chaptersIn(progress: String?): Int {
  val (first, last) = progress?.let(RANGE::find)?.destructured ?: return if (progress.hasNumber()) 1 else 0
  return ((last.toIntOrNull() ?: 0) - (first.toIntOrNull() ?: 0) + 1).coerceAtLeast(1)
}

private fun String?.hasNumber() = this?.any { it in '0'..'9' } == true

/** A chapter read or read again, or a manga completed. */
internal fun logged(id: Int, at: Long, status: String?, progress: String?) =
  Logged(at, LoggedRead(id, at, chaptersIn(progress)).takeIf { progress.hasNumber() || status == "completed" })

private fun day(at: Long) = localDay(at).number

/** [end] is the day with no read before it, by its number. */
internal data class Streak(val days: Int, val end: Long, /** Nothing older can make it longer. */ val final: Boolean) {
  val label
    get() = "$days${if (final) "" else "+"} day${if (days == 1 && final) "" else "s"}"
}

/** Today may still be empty: yesterday's streak holds until the day ends. */
internal fun streak(reads: Collection<LoggedRead>, now: Long, from: Long): Streak {
  val days = reads.mapTo(HashSet()) { day(it.at) }
  val today = day(now)
  val last = if (today in days) today else today - 1
  var end = last
  while (end in days) end--
  // The day the log starts in may have an earlier read.
  return Streak((last - end).toInt(), end, final = end > day(from))
}

/** The streak, the week from Monday and the last days. */
data class ReadingCard(
  val streak: String,
  val week: String,
  /** Whether each has a read, today the last. */
  val days: List<Boolean>,
) {
  val spokenDays
    get() = "Read on ${days.count { it }} of the last ${days.size} days"

  val spoken
    get() = "$streak reading streak, $week. $spokenDays"
}

internal fun ReadingLog.card(now: Long): ReadingCard {
  val today = day(now)
  // Day 0 was a Thursday.
  val monday = today - (today + 3) % 7
  val read = reads.mapTo(HashSet()) { day(it.at) }
  val week = reads.filter { day(it.at) >= monday }.sumOf { it.chapters }
  return ReadingCard(
    streak(reads, now, from).label,
    "$week chapter${if (week == 1) "" else "s"} this week",
    (today - DAYS + 1..today).map { it in read },
  )
}

/**
 * Asks for what is newer than this log, then back in time until the [days]
 * are in and the streak ends. Pages go by time, so a read meanwhile moves none.
 */
internal suspend fun ReadingLog?.refreshed(
  user: Int,
  now: Long,
  days: Int = DAYS,
  /** The newest are here already: only older ones are asked for. */
  fresh: Boolean = false,
  /** Those between the two times, both left out, the newest first; and whether there are more. */
  ask: suspend (since: Long, until: Long) -> Pair<List<Logged>, Boolean>,
): ReadingLog {
  val saved = this?.takeIf { it.user == user }
  val start = now - days * DAY
  val floor = start - LOOKBACK
  val reads = mutableMapOf<Int, LoggedRead>()
  var to = saved?.to ?: 0
  var from = NEWEST
  // After a long break, paging the gap costs more than starting over.
  var since = if (saved != null && !fresh && to - OVERLAP >= start) to - OVERLAP else floor
  if (saved != null && fresh) {
    saved.reads.associateByTo(reads) { it.id }
    from = saved.from
  }
  // Those sharing a second can be on two pages.
  var edge = 1
  var extra = 0
  while (from > floor && extra < MAX_PAGES) {
    if (from <= start) {
      if (streak(reads.values, now, from).final) break
      extra++
    }
    val last = from
    val (page, more) = ask(since, minOf(NEWEST, from + edge))
    for (activity in page) {
      activity.read?.let { reads[it.id] = it }
      to = maxOf(to, activity.at)
      from = activity.at
    }
    // A page full of one second would come back forever.
    edge = if (from == last) 0 else 1
    if (more && page.isNotEmpty()) continue
    from = since
    if (saved != null && since > floor) {
      saved.reads.forEach { if (it.id !in reads) reads[it.id] = it }
      from = saved.from
      since = floor
    }
  }
  // Older reads change neither the days, Stats' too, nor the streak.
  val needed = maxOf(STATS_DAYS.toLong(), day(now) - streak(reads.values, now, from).end)
  val cut = maxOf(from, now - (needed + 2) * DAY)
  val kept = reads.values.filter { it.at >= cut }.sortedByDescending { it.at }
  return ReadingLog(user, cut, to, kept, if (saved != null && fresh) saved.at else now)
}
