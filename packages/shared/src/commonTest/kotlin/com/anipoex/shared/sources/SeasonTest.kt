package com.anipoex.shared.sources

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.days

private val ONE = Prequel(1, listOf("Season One"), 81)
private val TWO = Prequel(2, listOf("Season Two", "Season Two Alt"), 40)
private const val NOW = 1_800_000_000_000

private fun ago(days: Int) = NOW - days.days.inWholeMilliseconds

private fun page(from: Int, to: Int) = (from..to).map { it.toDouble() }

/** The cases are the Expo app's. */
class SeasonTest {
  private fun Season.expect(offset: Int, reason: OffsetReason, title: String, from: Int, to: Int) {
    val found = autoOffset(this, title, page(from, to), NOW)
    assertEquals(offset to reason, found.offset to found.reason, "$title $from-$to")
  }

  @Test
  fun aFinishedSeasonsTotalDecidesWhateverTheTitle() {
    val season = Season(chapters = 21, prequels = listOf(ONE))
    assertEquals(
      AutoOffset(81, OffsetReason.Continues, "Season One"),
      autoOffset(season, "Another Name", page(1, 102), NOW),
    )
    season.expect(81, OffsetReason.Continues, "Season One", 1, 102)
    season.expect(0, OffsetReason.Restarts, "Another Name", 1, 21)
    Season(chapters = 121, prequels = listOf(ONE)).expect(0, OffsetReason.Restarts, "Season One", 1, 121)
    Season(chapters = 200, prequels = listOf(ONE)).expect(0, OffsetReason.Restarts, "T", 150, 200)
  }

  @Test
  fun anOffsetNeedsAClearMarginOverNone() {
    val shorter = ONE.copy(chapters = 72)
    val long = Season(chapters = 203, prequels = listOf(shorter))
    long.expect(0, OffsetReason.Restarts, "T", 1, 203)
    long.expect(72, OffsetReason.Continues, "T", 1, 275)
    // A guess of 100, which 160 - 72 is nearer to, but not by half again.
    Season(start = ago(365), prequels = listOf(shorter.copy(start = ago(628), end = ago(365))))
      .expect(0, OffsetReason.Restarts, "T", 1, 160)
    Season(chapters = 100, prequels = listOf(shorter)).expect(72, OffsetReason.Continues, "T", 1, 160)
  }

  @Test
  fun aRunningSeasonIsGuessedAtItsPrequelsPace() {
    val long = ONE.copy(chapters = 201, start = ago(2190), end = ago(730))
    val steady = Season(start = ago(730), prequels = listOf(long))
    steady.expect(0, OffsetReason.Restarts, "T", 0, 72)
    steady.expect(201, OffsetReason.Continues, "T", 1, 281)
    val new = Season(start = ago(12), prequels = listOf(ONE.copy(start = ago(1640), end = ago(20))))
    new.expect(81, OffsetReason.Continues, "Another Name", 1, 102)
    // Six years off between the two don't slow the pace.
    Season(start = ago(2190), prequels = listOf(ONE.copy(start = ago(5840), end = ago(4380))))
      .expect(0, OffsetReason.Restarts, "T", 1, 150)
  }

  @Test
  fun aPageThatEndsWithThePrequelIsThePrequels() {
    val long = Season(chapters = 203, prequels = listOf(ONE.copy(chapters = 72)))
    long.expect(72, OffsetReason.Prequel, "Another Name", 1, 71)
    val new = Season(start = ago(12), prequels = listOf(ONE.copy(start = ago(1640), end = ago(20))))
    new.expect(81, OffsetReason.Prequel, "Another Name", 1, 81)
    new.expect(0, OffsetReason.Restarts, "Another Name", 1, 2)
    Season(chapters = 150, prequels = listOf(ONE)).expect(0, OffsetReason.Restarts, "Another Name", 1, 30)
  }

  @Test
  fun theTitleDecidesOnlyWhenTheCountFitsBoth() {
    val alike = Season(chapters = 85, prequels = listOf(ONE))
    alike.expect(81, OffsetReason.Prequel, "Season One", 1, 81)
    alike.expect(0, OffsetReason.Restarts, "Another Name", 1, 81)
    Season(chapters = 78, prequels = listOf(ONE)).expect(0, OffsetReason.Restarts, "Season One", 1, 78)
  }

  @Test
  fun aGuessThatFitsNothingLeavesItToTheTitle() {
    val new = Season(start = ago(12), prequels = listOf(ONE.copy(start = ago(1640), end = ago(20))))
    new.expect(81, OffsetReason.Title, "Season One", 1, 30)
    new.expect(0, OffsetReason.Unsure, "Another Name", 1, 30)
    // About 60 expected: 15 may be a source behind.
    Season(start = ago(1200), prequels = listOf(ONE.copy(start = ago(4000), end = ago(2400))))
      .expect(0, OffsetReason.Unsure, "Season One", 1, 15)
  }

  @Test
  fun withoutACountAPageThatStartsLateCountsOn() {
    val unknown = Season(prequels = listOf(TWO, ONE))
    unknown.expect(40, OffsetReason.After, "T", 82, 102)
    unknown.expect(121, OffsetReason.After, "T", 122, 130)
    unknown.expect(40, OffsetReason.Title, "season two", 1, 60)
    unknown.expect(121, OffsetReason.Title, "Season One (Official)", 1, 150)
    unknown.expect(0, OffsetReason.Unsure, "Season Three", 1, 150)
    // A prequel with no end gives no pace.
    Season(start = ago(12), prequels = listOf(ONE.copy(start = ago(1640)))).expect(0, OffsetReason.Unsure, "T", 1, 102)
  }

  @Test
  fun withNoPrequelOrNoNumbersNothingIsTakenOff() {
    fun of(season: Season?, numbers: List<Double>) = autoOffset(season, "T", numbers, NOW)
    assertEquals(AutoOffset(0, OffsetReason.None), of(null, page(82, 102)))
    assertEquals(AutoOffset(0, OffsetReason.None), of(Season(chapters = 81, sequel = true), page(1, 90)))
    assertEquals(AutoOffset(0, OffsetReason.Restarts), of(Season(prequels = listOf(ONE)), listOf(-1.0, 0.0)))
  }

  @Test
  fun theUsersOwnOffsetWinsEvenAtZero() {
    val season = Season(prequels = listOf(ONE))
    assertEquals(Count(0), countOf(season, 0, "Season One", page(1, 81), NOW))
    assertEquals(Count(81), countOf(season, null, "Season One", page(1, 81), NOW))
    assertEquals(Count(0, unsure = true), countOf(season, null, "T", page(1, 81), NOW))
    assertEquals(Count(0, end = 81), countOf(Season(chapters = 81, sequel = true), null, "T", page(1, 90), NOW))
    assertEquals(null, Season(chapters = 81).end, "no sequel: the rest are extras")
  }

  @Test
  fun anOffsetThatReachesTheEndLeavesNothing() {
    assertTrue(onlyEarlier(81, page(1, 81)))
    assertFalse(onlyEarlier(80, page(1, 81)))
    assertFalse(onlyEarlier(81, listOf(-1.0)))
  }

  private fun probe(offset: Int?, unsure: Boolean? = null) =
    Probe("x", "x", 20.0, 20, matched = true, errored = false, offset = offset, unsure = unsure, updatedAt = 1)

  @Test
  fun aProbeCountedWithAnotherOffsetWaits() {
    val season = Season(prequels = listOf(ONE))
    val probes = mapOf("a" to probe(81), "b" to probe(0), "old" to probe(null))
    assertEquals(setOf("a", "b"), counted(probes, season, emptyMap()).keys)
    assertEquals(setOf("a"), counted(probes, season, mapOf("b" to 81)).keys)
    assertEquals(probes, counted(probes, null, mapOf("b" to 81)), "with no prequel every one counts")
  }

  @Test
  fun aPageInDoubtNeverStandsBesideOneAniListPlaced() {
    val season = Season(prequels = listOf(ONE))
    val doubt = mapOf("a" to probe(0, unsure = true))
    assertEquals(doubt, counted(doubt, season, emptyMap()))
    assertEquals(setOf("b"), counted(doubt + ("b" to probe(81)), season, emptyMap()).keys)
  }
}
