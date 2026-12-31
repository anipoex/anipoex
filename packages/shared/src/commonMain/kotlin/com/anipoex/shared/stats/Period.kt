package com.anipoex.shared.stats

import com.anipoex.shared.tracking.Day
import com.anipoex.shared.tracking.dayOf
import com.anipoex.shared.tracking.number
import kotlin.math.abs
import kotlin.math.log10
import kotlin.math.pow
import kotlin.math.roundToInt

/** The last days, today too, against as many before them. */
enum class Period(internal val days: Int) {
  Week(7),
  Month(28);

  val now
    get() = "Last $days days"

  val before
    get() = "$days days before"
}

enum class Trend { Up, Down, Flat }

data class Delta(val text: String, val trend: Trend, val spoken: String)

enum class KpiKind(val title: String) {
  Chapters("Chapters"),
  Days("Days read"),
  Streak("Streak"),
  Finished("Finished"),
}

data class Kpi(
  val kind: KpiKind,
  val value: String,
  /** The value in words. */
  internal val said: String,
  val unit: String? = null,
  /** Against the days before; [note] stands in its place. */
  val delta: Delta? = null,
  val note: String? = null,
  /** One of the two, a figure or a yes a day, today the last. */
  val bars: List<Int>? = null,
  val strip: List<Boolean>? = null,
) {
  val spoken
    get() = "${kind.title}: $said${delta?.let { ", ${it.spoken}" }.orEmpty()}"
}

/** A day of the week, or seven days of the month. */
data class Bar(
  val label: String,
  /** The day alone, where large text leaves no room for the month. */
  val short: String,
  val name: String,
  val now: Int,
  val before: Int,
) {
  val spoken
    get() = "$name: ${chapters(now)}, ${grouped(before)} before"
}

data class PeriodStats(
  val range: String,
  val kpis: List<Kpi>,
  val bars: List<Bar>,
  /** Where the axis ends, in [steps] whole ones. */
  val top: Int,
  val steps: Int,
  /** For a screen reader, before the bars. */
  val summary: String,
)

/** What was read in a day. A completion has no chapters. */
internal class Tally(val chapters: Int, val finished: Int)

internal fun grouped(count: Int) = "$count".reversed().chunked(3).joinToString(",").reversed()

internal fun chapters(count: Int) = "${grouped(count)} chapter${if (count == 1) "" else "s"}"

/** More is up, as every figure here counts reading. */
internal fun delta(now: Int, before: Int, days: Int, percent: Boolean = false): Delta {
  val than = "the $days days before"
  if (percent && before == 0 && now > 0) return Delta("New", Trend.Up, "up from none $than")
  val change = if (percent && before > 0) ((now - before) * 100.0 / before).roundToInt() else now - before
  if (change == 0) return Delta("Same", Trend.Flat, "same as $than")
  val text = "${grouped(abs(change))}${if (percent) "%" else ""}"
  return if (change > 0) Delta(text, Trend.Up, "$text more than $than") else Delta(text, Trend.Down, "$text fewer than $than")
}

internal fun range(first: Day, last: Day) =
  if (first.year == last.year) "${first.short} – ${last.label}" else "${first.label} – ${last.label}"

/** From 0 to at least [max], in at most five steps of 1, 2 or 5 and their tens. */
internal fun axis(max: Int): Pair<Int, Int> {
  val least = maxOf(max / 5.0, 1.0)
  val power = 10.0.pow(log10(least).toInt()).toInt()
  val step = (listOf(1, 2, 5).find { it * power >= least } ?: 10) * power
  val steps = maxOf((max + step - 1) / step, 1)
  return steps * step to steps
}

// Day 0 was a Thursday.
private val WEEKDAYS = listOf("Thursday", "Friday", "Saturday", "Sunday", "Monday", "Tuesday", "Wednesday")

/** [days] and [today] go by a day's number. */
internal fun periodStats(days: Map<Long, Tally>, today: Long, period: Period, streak: Kpi): PeriodStats {
  val count = period.days
  val now = (today - count + 1..today).toList()
  val before = now.map { it - count }
  fun List<Long>.chapters() = sumOf { days[it]?.chapters ?: 0 }
  fun List<Long>.finished() = sumOf { days[it]?.finished ?: 0 }
  fun List<Long>.read() = count { it in days }
  val bars =
    if (period == Period.Week)
      now.map { day ->
        val name = WEEKDAYS[(day % 7).toInt()]
        val letter = name.take(1)
        Bar(letter, letter, "$name, ${dayOf(day).short}", listOf(day).chapters(), listOf(day - count).chapters())
      }
    else
      now.chunked(7).mapIndexed { index, week ->
        val first = dayOf(week.first())
        // The month is named only where it turns.
        val turns = index == 0 || dayOf(week.first() - 7).month != first.month
        Bar(
          if (turns) first.short else "${first.day}", "${first.day}", "${first.short} – ${dayOf(week.last()).short}",
          week.chapters(), week.map { it - count }.chapters(),
        )
      }
  val (top, steps) = axis(bars.maxOf { maxOf(it.now, it.before) })
  val read = now.chapters()
  return PeriodStats(
    range(dayOf(now.first()), dayOf(today)),
    listOf(
      Kpi(
        KpiKind.Chapters, grouped(read), chapters(read), delta = delta(read, before.chapters(), count, percent = true),
        bars = now.map { days[it]?.chapters ?: 0 },
      ),
      Kpi(
        KpiKind.Days, "${now.read()}", "${now.read()} of $count days", "/$count", delta(now.read(), before.read(), count),
        strip = now.map { it in days },
      ),
      streak,
      Kpi(
        KpiKind.Finished, "${now.finished()}", "${now.finished()} finished",
        delta = delta(now.finished(), before.finished(), count), bars = now.map { days[it]?.finished ?: 0 },
      ),
    ),
    bars, top, steps,
    "Chapters, last $count days: ${grouped(read)}; the $count days before: ${grouped(before.chapters())}",
  )
}

/** The most days in a row among them. */
internal fun longestRun(days: Set<Long>): Int {
  var longest = 0
  for (first in days) if (first - 1 !in days) {
    var end = first
    while (end in days) end++
    longest = maxOf(longest, (end - first).toInt())
  }
  return longest
}
