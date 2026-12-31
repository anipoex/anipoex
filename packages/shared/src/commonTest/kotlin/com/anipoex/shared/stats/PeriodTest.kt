package com.anipoex.shared.stats

import com.anipoex.shared.tracking.Day
import com.anipoex.shared.tracking.dayOf
import com.anipoex.shared.tracking.number
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

/** The Expo app's cases (`period.test.ts`, `reading-stats.test.ts`). */
class PeriodTest {
  /** A Thursday. */
  private val today = Day(2026, 12, 10)
  private val streak = Kpi(KpiKind.Streak, "3", "3 days")

  private fun stats(period: Period, vararg read: Pair<Day, Int>) =
    periodStats(
      read.associate { (day, chapters) -> day.number to Tally(chapters, if (chapters == 0) 1 else 0) },
      today.number, period, streak,
    )

  private fun PeriodStats.the(kind: KpiKind) = kpis.first { it.kind == kind }

  private fun december(day: Int) = Day(2026, 12, day)

  @Test
  fun aDayHasItsNumberAndBack() {
    for (day in listOf(Day(1970, 1, 1), Day(2028, 2, 29), Day(2026, 12, 31))) assertEquals(day, dayOf(day.number))
  }

  @Test
  fun aChangeIsAPercentOrACount() {
    assertEquals(Delta("48%", Trend.Up, "48% more than the 7 days before"), delta(43, 29, 7, percent = true))
    assertEquals("75%" to Trend.Down, delta(1, 4, 7, percent = true).run { text to trend })
    assertEquals("1" to Trend.Up, delta(6, 5, 28).run { text to trend })
    assertEquals("2 fewer than the 7 days before", delta(2, 4, 7).spoken)
    assertEquals(Delta("Same", Trend.Flat, "same as the 7 days before"), delta(6, 6, 7))
    assertEquals("Same", delta(0, 0, 7, percent = true).text)
    assertEquals("Same", delta(1001, 1000, 28, percent = true).text)
    assertEquals(Delta("New", Trend.Up, "up from none the 7 days before"), delta(3, 0, 7, percent = true))
  }

  @Test
  fun aWeekIsTheLastSevenDaysAgainstTheSevenBefore() {
    val stats =
      stats(
        Period.Week, today to 5, december(4) to 2, december(3) to 3, Day(2026, 11, 27) to 4, Day(2026, 11, 26) to 9,
      )
    assertEquals("Dec 4 – Dec 10, 2026", stats.range)
    assertEquals("7" to "Same", stats.the(KpiKind.Chapters).run { value to delta?.text })
    assertEquals(listOf(2, 0, 0, 0, 0, 0, 5), stats.the(KpiKind.Chapters).bars)
    assertEquals("2" to "/7", stats.the(KpiKind.Days).run { value to unit })
    assertEquals(listOf(true, false, false, false, false, false, true), stats.the(KpiKind.Days).strip)
    assertEquals("Days read: 2 of 7 days, same as the 7 days before", stats.the(KpiKind.Days).spoken)
    assertEquals(streak, stats.the(KpiKind.Streak))
  }

  @Test
  fun eachDayGoesWithTheSameWeekdayBefore() {
    val stats = stats(Period.Week, today to 6, december(3) to 2, december(4) to 1)
    assertEquals(listOf("F", "S", "S", "M", "T", "W", "T"), stats.bars.map { it.label })
    assertEquals(1 to 0, stats.bars.first().run { now to before })
    assertEquals("Thursday, Dec 10: 6 chapters, 2 before", stats.bars.last().spoken)
    assertEquals("Chapters, last 7 days: 7; the 7 days before: 2", stats.summary)
  }

  @Test
  fun aCompletionIsADayReadWithNoChapters() {
    val stats = stats(Period.Week, december(9) to 0, december(8) to 3, december(1) to 0, december(2) to 0)
    assertEquals("3", stats.the(KpiKind.Chapters).value)
    assertEquals("2", stats.the(KpiKind.Days).value)
    val finished = stats.the(KpiKind.Finished)
    assertEquals("1", finished.value)
    assertEquals("1" to Trend.Down, finished.delta?.run { text to trend })
    assertEquals(listOf(0, 0, 0, 0, 0, 1, 0), finished.bars)
  }

  @Test
  fun aMonthGoesSevenDaysAtATime() {
    val stats =
      stats(
        Period.Month, Day(2026, 11, 13) to 4, Day(2026, 11, 12) to 2, Day(2026, 10, 16) to 3, Day(2026, 10, 15) to 50,
        Day(2026, 11, 19) to 2, today to 3,
      )
    assertEquals("Nov 13 – Dec 10, 2026", stats.range)
    assertEquals("9" to "80%", stats.the(KpiKind.Chapters).run { value to delta?.text })
    assertEquals(listOf("Nov 13", "20", "27", "Dec 4"), stats.bars.map { it.label })
    assertEquals(listOf("13", "20", "27", "4"), stats.bars.map { it.short })
    assertEquals(listOf(6, 0, 0, 3), stats.bars.map { it.now })
    assertEquals(listOf(3, 0, 0, 2), stats.bars.map { it.before })
    assertEquals("Dec 4 – Dec 10", stats.bars.last().name)
  }

  @Test
  fun aRangeAcrossNewYearNamesBoth() =
    assertEquals("Dec 28, 2026 – Jan 3, 2027", range(Day(2026, 12, 28), Day(2027, 1, 3)))

  @Test
  fun theAxisHasFewWholeSteps() {
    val said = listOf(0, 1, 2, 3, 5, 6, 7, 14, 26, 51, 1000, 1234).map(::axis)
    assertEquals(
      listOf(1 to 1, 1 to 1, 2 to 2, 3 to 3, 5 to 5, 6 to 3, 8 to 4, 15 to 3, 30 to 3, 60 to 3, 1000 to 5, 1500 to 3),
      said,
    )
    for (max in 0..3000) axis(max).let { (top, steps) -> assertTrue(top >= max && top % steps == 0 && steps <= 5, "$max") }
    val stats = stats(Period.Week, today to 3, december(3) to 14)
    assertEquals(15 to 3, stats.top to stats.steps)
  }

  @Test
  fun theLongestRunIsAmongThoseGiven() {
    assertEquals(0, longestRun(emptySet()))
    assertEquals(3, longestRun(setOf(1, 2, 6, 7, 8, 12)))
  }

  @Test
  fun thousandsAreGrouped() = assertEquals(listOf("0", "999", "1,234", "12,345,678"), listOf(0, 999, 1234, 12345678).map(::grouped))
}
