package com.anipoex.shared

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.time.Instant

private const val DAY = 86_400L

class TimeAgoTest {
  private fun ago(seconds: Long) = timeAgo(0, Instant.fromEpochSeconds(seconds))

  @Test
  fun theUnitGrowsWithTheTime() {
    val at = listOf(30, 5 * 60, 3 * 3600, 2 * DAY, 7 * DAY, 29 * DAY, 30 * DAY, 364 * DAY, 1451 * DAY)
    assertEquals(listOf("now", "5m", "3h", "2d", "1w", "4w", "1mo", "11mo", "3y"), at.map { ago(it).compact })
  }

  @Test
  fun aSentenceSaysAgoAndAloudTheUnitIsAWord() {
    fun both(seconds: Long) = ago(seconds).let { it.short to it.spoken }
    assertEquals("just now" to "just now", both(30))
    assertEquals("1m ago" to "1 minute ago", both(60))
    assertEquals("3h ago" to "3 hours ago", both(3 * 3600))
    assertEquals("1w ago" to "1 week ago", both(7 * DAY))
    assertEquals("3y ago" to "3 years ago", both(1451 * DAY))
  }
}
