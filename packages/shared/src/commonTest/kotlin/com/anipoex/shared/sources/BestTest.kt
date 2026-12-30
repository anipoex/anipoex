package com.anipoex.shared.sources

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

private fun probe(latest: Double, gaps: List<Int>? = null) =
  Probe("x", "x", latest, count = 1, matched = true, errored = false, gaps = gaps, updatedAt = 1)

private val NO_MATCH = probe(0.0).copy(count = 0, matched = false)
private val FAILED = NO_MATCH.copy(errored = true)

private fun sources(ids: String) = ids.map { SourceItem("$it", "$it", "$it", "en", null, null) }

private fun leavingOut(id: String) = Judged(mapOf(id to Exclusion("other", 1)))

private fun ranking(read: Int = 0, challenged: Set<String> = emptySet()) = Ranking(read, challenged, listOf("en"))

class BestTest {
  @Test
  fun aNumberFarFromTheOthersIsSuspicious() {
    fun odd(latest: Double, vararg others: Double, judged: Judged = Judged()) =
      "a" in suspicious("abcd".map { "$it" }, judged, mapOf("a" to probe(latest)) + "bcd".map { "$it" }.zip(others.map { probe(it) }))
    assertTrue(odd(63.0, 40.0, 44.0), "past twenty over their median, 42")
    assertFalse(odd(62.0, 40.0, 44.0))
    assertFalse(odd(500.0, 40.0), "one other says nothing")
    assertTrue(odd(61.0, 1.0, 40.0, 300.0), "the one in the middle counts")
    assertFalse(odd(500.0, 40.0, 41.0, judged = leavingOut("b")), "one left out doesn't count")
  }

  @Test
  fun aSuspiciousSourceIsNeverPicked() {
    val probes =
      mapOf(
        "a" to probe(500.0),
        "b" to NO_MATCH,
        "c" to FAILED,
        "d" to probe(41.0),
        "e" to probe(40.0),
        "f" to probe(42.0),
      )
    assertEquals("de", readable("abcdefg".map { "$it" }, leavingOut("f"), probes).joinToString(""))
    assertEquals("d", best(sources("abcdefg"), leavingOut("f"), probes, ranking()))
    assertNull(best(sources("bc"), Judged(), probes, ranking()))
  }

  @Test
  fun aTieGoesToASiteWithNoCheck() {
    val tied = mapOf("a" to probe(42.0), "b" to probe(42.0))
    assertEquals("a", best(sources("ab"), Judged(), tied, ranking()))
    assertEquals("b", best(sources("ab"), Judged(), tied, ranking(challenged = setOf("a"))))
    assertEquals("a", best(sources("ab"), Judged(), tied + ("a" to probe(43.0)), ranking(challenged = setOf("a"))))
  }

  private val further = mapOf("a" to probe(141.0), "b" to probe(140.0))

  private fun next(match: SourceMatch?, probes: Map<String, Probe> = further, read: Int = 0, best: String? = "a") =
    nextPick(match, best, probes, read)

  @Test
  fun aScanPicksWhenNothingIsChosenOrItChoseBefore() {
    assertEquals("a", next(null))
    assertEquals("a", next(SourceMatch("b", auto = true)))
    assertNull(next(SourceMatch("a", auto = true)))
    assertNull(next(null, best = null))
  }

  @Test
  fun aHandPickIsReplacedOnlyByOneThatReachesFurther() {
    assertEquals("a", next(SourceMatch("b")))
    assertNull(next(SourceMatch("b"), mapOf("a" to probe(140.5), "b" to probe(140.0))), "a tie")
    assertNull(next(SourceMatch("b"), mapOf("a" to probe(128.0, listOf(127)), "b" to probe(126.0)), 124), "a gap")
    assertNull(next(SourceMatch("b"), further + ("b" to FAILED)), "nobody knows how far it goes")
    assertNull(next(SourceMatch("b"), further - "b"))
  }

  @Test
  fun oddNumbersAreTheFirstReasonOffered() {
    val row = SourceRow(SourceItem("a", "A", "A", "en", null, null), SourceStatus("+1", Tone.Good), false, null, false)
    assertEquals(Reason.entries, row.reasons)
    assertEquals(Reason.Numbers, row.copy(suspicious = true).reasons.first())
    assertEquals(Reason.entries.toSet(), row.copy(suspicious = true).reasons.toSet())
  }

  @Test
  fun theScanIsSaidInPlaceOfTheSource() {
    val state = SourcesState(progress = 2)
    assertEquals("Read · c.2", state.reading)
    assertEquals("Scanning 3 of 12", state.copy(scan = ScanProgress(3, 12)).reading)
  }
}
