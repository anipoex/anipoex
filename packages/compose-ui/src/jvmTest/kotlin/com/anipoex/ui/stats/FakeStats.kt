package com.anipoex.ui.stats

import com.anipoex.shared.stats.Bar
import com.anipoex.shared.stats.Delta
import com.anipoex.shared.stats.GenreShare
import com.anipoex.shared.stats.Kpi
import com.anipoex.shared.stats.KpiKind
import com.anipoex.shared.stats.Period
import com.anipoex.shared.stats.PeriodStats
import com.anipoex.shared.stats.RecentRow
import com.anipoex.shared.stats.Stats
import com.anipoex.shared.stats.StatsState
import com.anipoex.shared.stats.Trend
import com.anipoex.shared.tracking.ListStatus
import kotlinx.coroutines.flow.MutableStateFlow

internal val week =
  PeriodStats(
    "Dec 25 – 31",
    listOf(
      Kpi(KpiKind.Chapters, "37", "37 chapters", delta = Delta("48%", Trend.Up, "48% more than the 7 days before"), bars = listOf(3, 0, 9, 5, 12, 6, 2)),
      Kpi(KpiKind.Days, "6", "6 of 7 days", "/7", Delta("Same", Trend.Flat, "the same"), strip = List(7) { it != 1 }),
      Kpi(KpiKind.Streak, "5", "5 days, best 11", "days", note = "Best 11", strip = List(14) { it > 8 }),
      Kpi(KpiKind.Finished, "1", "1 finished", delta = Delta("2", Trend.Down, "2 fewer"), bars = listOf(0, 0, 0, 1, 0, 0, 0)),
    ),
    listOf("Fri", "Sat", "Sun", "Mon", "Tue", "Wed", "Thu").mapIndexed { at, it ->
      Bar(it, it.take(1), it, listOf(3, 0, 9, 5, 12, 6, 2)[at], listOf(4, 2, 0, 7, 3, 5, 4)[at])
    },
    15,
    3,
    "Chapters: 37 in the last 7 days, 25 before",
  )

internal class FakeStats(
  start: StatsState =
    StatsState(
      stats = week,
      genres =
        listOf(
          GenreShare("Drama", "1,500 ch", 1.0, "75% of chapters", "Drama: 1,500 chapters, 75% of chapters"),
          GenreShare("Action", "300 ch", 0.2, "15% of chapters", "Action: 300 chapters, 15% of chapters"),
        ),
      recent =
        listOf(
          RecentRow(1, "Moon River", null, "Ch. 12 · 5m ago", ListStatus.Reading, "Moon River, Reading, chapter 12"),
          RecentRow(2, "Harbor", null, "Yesterday", ListStatus.Completed, "Harbor, Completed"),
        ),
      page = "https://example.org/stats",
    )
) : Stats {
  override val state = MutableStateFlow(start)
  override val label = MutableStateFlow("5 days")
  val asked = mutableListOf<String>()

  override fun opened() {
    asked += "opened"
  }

  override fun retry() {
    asked += "retry"
  }

  override fun show(period: Period) {
    asked += "show $period"
    state.value = state.value.copy(period = period)
  }
}
