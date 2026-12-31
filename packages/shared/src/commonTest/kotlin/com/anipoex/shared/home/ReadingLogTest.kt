package com.anipoex.shared.home

import com.anipoex.shared.tracking.Day
import com.anipoex.shared.tracking.localDay
import com.anipoex.shared.tracking.number
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.test.runTest

private const val DAY = 86_400L

class ReadingLogTest {
  /** Noon in the device's own zone, so a day more or less is always another day. */
  private val now = generateSequence(1_800_000_000L) { it + 3600 }.first { hour(it) == 12 }

  private fun hour(at: Long) = (0..23).first { localDay(at - it * 3600L) != localDay(at - (it + 1) * 3600L) }

  private fun read(ago: Int, chapters: Int = 1, id: Int = 1000 - ago) = LoggedRead(id, now - ago * DAY, chapters)

  private fun reads(vararg ago: Int) = ago.map { read(it) }

  /** AniList's side: every activity, the newest first, fifty a page. */
  private var account = emptyList<Logged>()
  private val asked = mutableListOf<Pair<Long, Long>>()
  private var size = 50

  private suspend fun ReadingLog?.refresh(user: Int = 7, days: Int = 14, fresh: Boolean = false) =
    refreshed(user, now, days, fresh) { since, until ->
      asked += since to until
      val all = account.filter { it.at in since + 1..<until }
      all.take(size) to (all.size > size)
    }

  private fun log(reads: List<LoggedRead>) = reads.map { Logged(it.at, it) }

  @Test
  fun aRangeCountsItsChapters() {
    assertEquals(listOf(7, 1, 1, 0, 0, 1), listOf("40 - 46", "46", "46 - 40", null, "", "12.5").map(::chaptersIn))
  }

  @Test
  fun plansAndDropsAreNoReads() {
    assertNull(logged(1, now, "plans to read", null).read)
    assertEquals(0, logged(1, now, "completed", null).read?.chapters)
    assertEquals(3, logged(1, now, "reread chapter", "1 - 3").read?.chapters)
  }

  @Test
  fun daysAreNumberedInARow() {
    assertEquals(0, Day(1970, 1, 1).number)
    assertEquals(1, Day(2028, 3, 1).number - Day(2028, 2, 29).number)
    assertEquals(1, Day(2027, 1, 1).number - Day(2026, 12, 31).number)
  }

  @Test
  fun todayMayStillBeEmpty() {
    fun days(vararg ago: Int) = streak(reads(*ago), now, 0).days
    assertEquals(3, days(0, 1, 2))
    assertEquals(3, days(1, 2, 3))
    assertEquals(0, days(2, 3))
    assertEquals(2, days(0, 1, 3, 4))
    assertEquals(0, days())
  }

  @Test
  fun aStreakPastWhatWasReadSaysPlus() {
    fun label(from: Int, vararg ago: Int) = streak(reads(*ago), now, now - from * DAY).label
    assertEquals("2 days", label(5, 0, 1))
    assertEquals("1 day", label(5, 0))
    assertEquals("0 days", label(5))
    assertEquals("3+ days", label(3, 0, 1, 2))
    assertEquals("1+ days", label(1, 0))
  }

  @Test
  fun theCardSaysTheWeekFromMondayAndTheLastDays() {
    val sinceMonday = ((localDay(now).number + 3) % 7).toInt()
    val all = listOf(read(sinceMonday, 5), read(sinceMonday + 1, 90), read(13), read(14))
    val card = ReadingLog(7, 0, now, all).card(now)
    assertEquals("5 chapters this week", card.week)
    assertEquals(14, card.days.size)
    assertTrue(card.days.first())
    assertEquals(3, card.days.count { it })
    assertEquals("Read on 3 of the last 14 days", card.spokenDays)
    assertTrue(card.spoken.endsWith(" reading streak, 5 chapters this week. Read on 3 of the last 14 days"))
    assertEquals("1 chapter this week", ReadingLog(7, 0, now, listOf(read(0))).card(now).week)
  }

  @Test
  fun itStopsOnceTheDaysAreInAndTheStreakEnded() = runTest {
    size = 5
    account = log((0..60).filter { it != 3 }.map { read(it) })
    val log = null.refresh()
    // Each page starts at the last read of the one before: four of five reach the 14 days.
    assertEquals(4, asked.size)
    assertEquals("3 days", log.card(now).streak)
    assertEquals(13, log.card(now).days.count { it })
  }

  @Test
  fun aLongStreakIsLookedForInTenMorePages() = runTest {
    size = 5
    account = log((0..200).map { read(it) })
    val log = null.refresh()
    assertTrue(log.card(now).streak.endsWith("+ days"), log.card(now).streak)
    assertEquals(4 + 10, asked.size)
    // The next time goes on from there.
    asked.clear()
    val next = log.refresh()
    assertTrue(asked.size <= 11)
    assertTrue(next.reads.size > log.reads.size)
  }

  @Test
  fun onlyWhatIsNewIsAskedAgain() = runTest {
    account = log(listOf(read(2), read(3)))
    val first = null.refresh()
    asked.clear()
    // The last one grew, and another came.
    account = log(listOf(read(0), read(2, chapters = 4), read(3)))
    val next = first.refresh()
    assertEquals(listOf(now - 3 * DAY to Int.MAX_VALUE.toLong()), asked)
    assertEquals(listOf(1, 4, 1), next.reads.map { it.chapters })
  }

  @Test
  fun thoseOfOneSecondOnTwoPagesAreAllThere() = runTest {
    size = 2
    account = log(listOf(read(1, id = 3), read(1, id = 2), read(1, id = 1)))
    val log = null.refresh()
    // A page full of the same second can't be told from the next, so it steps past.
    assertEquals(setOf(3, 2), log.reads.map { it.id }.toSet())
    assertTrue(asked.size < 5)
    size = 3
    account = log(listOf(read(0, id = 5), read(1, id = 3), read(1, id = 2), read(1, id = 1)))
    assertEquals(setOf(5, 3, 2, 1), null.refresh().reads.map { it.id }.toSet())
  }

  @Test
  fun afterALongBreakItStartsOver() = runTest {
    account = log(listOf(read(40)))
    val old = null.refresh()
    asked.clear()
    old.refresh()
    assertTrue(asked.single().first < now - 300 * DAY)
  }

  @Test
  fun oldReadsAreDropped() = runTest {
    account = log(listOf(read(0), read(10), read(100)))
    assertEquals(2, null.refresh().reads.size)
  }

  @Test
  fun onlyTheDaysMissingAreAskedForSoonAfter() = runTest {
    size = 5
    account = log((0..100 step 2).map { read(it) })
    val card = null.refresh()
    asked.clear()
    val all = card.refresh(days = 57, fresh = true)
    assertEquals(card.from + 1, asked.first().second, "from where the others end")
    assertTrue(all.from <= now - 57 * DAY)
    assertEquals((0..56 step 2).map { now - it * DAY }, all.reads.map { it.at }.filter { it >= now - 56 * DAY })
    assertEquals(card.at to card.card(now), all.at to all.card(now))
  }

  /** Home asks for less than Stats, and must not undo it. */
  @Test
  fun theCardKeepsTheDaysOfStats() = runTest {
    account = log((0..100 step 2).map { read(it) })
    val all = null.refresh(days = 57)
    val next = all.refresh()
    assertEquals(all.from, next.from)
    assertEquals(all.reads, next.reads)
  }

  @Test
  fun anotherAccountsAreNotMixed() = runTest {
    account = log(listOf(read(1)))
    val mine = null.refresh(user = 7)
    account = emptyList()
    val theirs = mine.refresh(user = 8)
    assertEquals(8 to 0, theirs.user to theirs.reads.size)
    assertFalse(theirs.card(now).days.any { it })
  }
}
