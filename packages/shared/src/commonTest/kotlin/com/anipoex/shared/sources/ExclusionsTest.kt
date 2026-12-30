package com.anipoex.shared.sources

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertSame
import kotlin.test.assertTrue
import kotlinx.serialization.json.Json

private const val NOW = 1_000L
private const val DAY = 86_400_000L

private fun probe(latest: Double) =
  Probe("x", "x", latest, count = 1, matched = true, errored = false, updatedAt = 5)

private val NO_MATCH = probe(0.0).copy(count = 0, matched = false)
private val FAILED = NO_MATCH.copy(errored = true, error = "HTTP 403")

private fun excluded(reason: Reason, at: Long = 1) = Judged(mapOf("a" to Exclusion(reason.key, at)))

class ExclusionsTest {
  private fun judged(
    probe: Probe,
    from: Judged = Judged(),
    before: Probe? = null,
    read: Int = 30,
    chosen: String? = null,
  ) = from.judge("a", probe, before, read, chosen, NOW)

  @Test
  fun leavingOneOutByHandPinsIt() {
    val out = Judged().decide("a", Reason.Numbers, NOW)
    assertEquals(Judged(mapOf("a" to Exclusion("bad-numbering", NOW)), mapOf("a" to Pin(NOW))), out)
    assertTrue(out.excludes("a"))
    assertTrue(out.byHand("a"))
  }

  /** The sync needs to know that it was removed. */
  @Test
  fun aRemovedExclusionIsKeptAsRemoved() {
    val back = excluded(Reason.Other).decide("a", null, NOW)
    assertEquals(mapOf("a" to Exclusion("other", NOW, deletedAt = NOW)), back.excluded)
    assertFalse(back.excludes("a"))
    assertTrue(back.byHand("a"))
    assertEquals(Judged(pins = mapOf("a" to Pin(NOW))), Judged().decide("a", null, NOW), "nothing to remove")
  }

  @Test
  fun aSourceThatCannotServeIsLeftOut() {
    assertEquals(mapOf("a" to Exclusion("outdated", 5)), judged(probe(20.0)).excluded)
    assertEquals(mapOf("a" to Exclusion("not-matched", 5)), judged(NO_MATCH).excluded)
    assertEquals(Judged(), judged(probe(20.5)), "under ten behind")
    assertEquals(Judged(), judged(probe(5.0), read = 0), "nothing read yet")
  }

  @Test
  fun oneErrorIsNotEnoughToExclude() {
    assertEquals(Judged(), judged(FAILED))
    assertEquals(Judged(), judged(FAILED, before = probe(40.0)))
    assertEquals(mapOf("a" to Exclusion("error-found", 5)), judged(FAILED, before = FAILED).excluded)
  }

  @Test
  fun theChosenSourceIsSparedALagButNotANoMatch() {
    assertEquals(Judged(), judged(FAILED, before = FAILED, chosen = "a"))
    assertEquals(Judged(), judged(probe(5.0), chosen = "a"))
    assertTrue(judged(NO_MATCH, chosen = "a").excludes("a"))
  }

  @Test
  fun whatWasDecidedByHandIsNeverJudged() {
    val kept = Judged().decide("a", null, 1)
    assertSame(kept, judged(NO_MATCH, kept))
    val left = Judged().decide("a", Reason.Other, 1)
    assertSame(left, judged(probe(40.0), left))
    val unpinned = Judged(pins = mapOf("a" to Pin(1, deletedAt = 2)))
    assertTrue(judged(NO_MATCH, unpinned).excludes("a"))
  }

  @Test
  fun oneLeftOutByItselfComesBackOnceItServes() {
    val back = judged(probe(40.0), excluded(Reason.Error))
    assertEquals(mapOf("a" to Exclusion("error-found", NOW, deletedAt = NOW)), back.excluded)
    assertEquals(mapOf("a" to Exclusion("outdated", 5)), judged(probe(5.0), excluded(Reason.Error)).excluded)
    assertEquals(mapOf("a" to Exclusion("error-found", 5)), judged(FAILED, excluded(Reason.Behind)).excluded)
  }

  @Test
  fun onlyWhatItLeftOutByItselfExpires() {
    val some =
      Judged(
        mapOf(
          "old" to Exclusion("outdated", 0),
          "fresh" to Exclusion("outdated", 6 * DAY),
          "mine" to Exclusion("other", 0),
          "removed" to Exclusion("other", 0, deletedAt = 0),
        ),
        mapOf("mine" to Pin(0)),
      )
    assertEquals(setOf("old"), some.expired(7 * DAY))
  }

  @Test
  fun retryingLeavesWhatTheUserDecided() {
    val some = Judged(mapOf("a" to Exclusion("outdated", 1), "b" to Exclusion("other", 1)), mapOf("b" to Pin(1)))
    val retried = some.withoutAuto(NOW)
    assertFalse(retried.excludes("a"))
    assertEquals(Exclusion("other", 1), retried.excluded["b"])
    assertEquals(some.pins, retried.pins)
  }

  @Test
  fun resettingRemovesThemAll() {
    val gone = Exclusion("other", 1, deletedAt = 2)
    val reset = Judged(mapOf("a" to Exclusion("other", 1), "b" to gone), mapOf("a" to Pin(1))).reset(NOW)
    assertEquals(mapOf("a" to Exclusion("other", NOW, NOW), "b" to gone), reset.excluded)
    assertEquals(mapOf("a" to Pin(NOW, NOW)), reset.pins)
  }

  /** The Expo app's shape, which it syncs. */
  @Test
  fun theyAreWrittenAsTheExpoAppDoes() {
    assertEquals("""{"reason":"bad-numbering","updatedAt":1}""", Json.encodeToString(Exclusion("bad-numbering", 1)))
    assertEquals("""{"updatedAt":1,"deletedAt":2}""", Json.encodeToString(Pin(1, 2)))
    assertEquals(
      listOf("outdated", "bad-numbering", "not-matched", "error-found", "other"),
      Reason.entries.map { it.key },
    )
    assertEquals(Reason.Other, reasonOf("one from a later version"))
  }
}
