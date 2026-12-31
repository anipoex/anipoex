package com.anipoex.shared.sources

import com.anipoex.shared.detail.Chain
import com.anipoex.shared.detail.TitleRow
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.async
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest

/** Its two chapters come first in a page that numbers on. */
private val PREQUEL = Prequel(9, listOf("One"), 2)

class SeenReachTest : SourcesSetup() {
  private lateinit var sources: EngineSources

  private suspend fun TestScope.reading(ids: String, read: Int = 3) {
    installed.value = ids.map { extension("$it") }
    progress.value = read
    sources = open()
    kept.loaded()
  }

  private fun upTo(last: Int) = chapters(*(last downTo 1).toList().toIntArray())

  private fun has(source: String, last: Int) {
    answers["chapters $source"] = { upTo(last) }
  }

  private fun fails(source: String) {
    answers["chapters $source"] = { error("HTTP 500") }
  }

  private suspend fun probe(source: String, latest: Int, offset: Int? = 0, unsure: Boolean? = null) =
    kept.record(
      1, source,
      Probe(
        source, "Source $source", latest.toDouble(), latest, matched = latest > 0, errored = false,
        offset = offset, unsure = unsure, updatedAt = 1,
      ),
    )

  private suspend fun news(vararg only: String): Int? =
    sources.scan(1, listOf(TitleRow("Romaji", "One")), only.toSet().ifEmpty { null }).grew

  private fun seen() = kept.state.value.seen["1"]

  @Test
  fun newsStartPastTheReachBeforeAndAFirstMatchHasNone() = runTest {
    reading("a")
    has("a", 5)
    assertNull(news())
    assertEquals(Seen(5, "a"), seen())
    has("a", 8)
    assertEquals(5, news())
    assertNull(news())
  }

  @Test
  fun newsStartPastTheProgressWhenItIsFurther() = runTest {
    reading("a", read = 7)
    probe("a", 5)
    has("a", 9)
    assertEquals(7, news())
  }

  @Test
  fun aSourceThatFailedDoesNotTellItsChaptersAgain() = runTest {
    reading("ab")
    probe("a", 8)
    probe("b", 6)
    kept.saw(1, Seen(8, "a"))
    fails("a")
    has("b", 6)
    assertNull(news())
    assertEquals(Seen(8, "a"), seen())
    has("a", 8)
    assertNull(news())
  }

  @Test
  fun aSourceWithNoMatchLastTimeDoesNotTellItsChaptersAgain() = runTest {
    reading("a")
    probe("a", 0)
    kept.saw(1, Seen(8, "a"))
    has("a", 8)
    assertNull(news())
  }

  @Test
  fun aMangaWhoseSourcesAllFailedStillTellsOfNewOnes() = runTest {
    reading("a")
    kept.saw(1, Seen(5, "a"))
    fails("a")
    assertNull(news())
    has("a", 8)
    assertEquals(5, news())
    assertEquals(Seen(8, "a"), seen())
  }

  @Test
  fun aRescanThatEndsFirstDoesNotHideWhatTheWholeScanFound() = runTest {
    reading("ab")
    probe("a", 10)
    probe("b", 9)
    kept.saw(1, Seen(10, "a"))
    val gate = CompletableDeferred<Unit>()
    has("a", 12)
    answers["chapters b"] = { gate.await(); upTo(9) }
    val all = async { news() }
    until { seen()?.reach == 12 && "a" !in kept.scans.value[1]?.sources.orEmpty() }
    assertNull(news("a"))
    gate.complete(Unit)
    assertEquals(10, all.await())
  }

  @Test
  fun aWrongPageGivesUpItsReach() = runTest {
    reading("wbc", read = 30)
    probe("w", 150)
    probe("b", 40)
    probe("c", 41)
    kept.saw(1, Seen(150, "w"))
    has("w", 150)
    has("b", 45)
    has("c", 41)
    assertEquals(41, news())
    assertEquals(Seen(45, "b"), seen())
  }

  @Test
  fun aSourceAScanLeftOutGivesUpItsReach() = runTest {
    reading("ab")
    probe("a", 8)
    probe("b", 6)
    kept.saw(1, Seen(8, "a"))
    kept.judge(1) { it.copy(excluded = mapOf("a" to Exclusion(Reason.Behind.key, now))) }
    has("b", 7)
    assertEquals(6, news())
    assertEquals(Seen(7, "b"), seen())
  }

  @Test
  fun aPageCountedFromOneGivesUpItsReachOnceItStopsCounting() = runTest {
    reading("up", read = 30)
    kept.keepSeason(1, Chain(Season(prequels = listOf(PREQUEL.copy(titles = listOf("Zero"))))))
    probe("u", 121, unsure = true)
    probe("p", 38)
    kept.saw(1, Seen(121, "u"))
    has("p", 41)
    // Placed by hand, so that it counts for sure.
    kept.keepOffset(1, "p", 0)
    kept.saw(1, Seen(121, "u"))
    assertEquals(38, news("p"))
    assertEquals(Seen(41, "p"), seen())
  }

  @Test
  fun aPageCountedWithAnotherOffsetIsNoNewsAndTheOthersStillAre() = runTest {
    reading("ab")
    kept.keepSeason(1, Chain(Season(prequels = listOf(PREQUEL))))
    // Ahead of the recount, as if it had been read before AniList knew the prequel.
    probe("a", 5, offset = 0)
    kept.saw(1, Seen(9, "a"))
    has("a", 9)
    assertNull(news("a"))
    assertEquals(Seen(7, "a"), seen())
    probe("a", 5, offset = 0)
    probe("b", 3, offset = 2)
    kept.saw(1, Seen(5, "a"))
    has("b", 9)
    // The 7 of the first is its old 9; that of the other is new.
    assertEquals(5, news())
  }

  @Test
  fun anOffsetSetMeanwhileMutesTheScan() = runTest {
    reading("a")
    has("a", 5)
    news()
    val gate = CompletableDeferred<Unit>()
    answers["chapters a"] = { gate.await(); upTo(8) }
    val scan = async { news() }
    until { "chapters a" in asked.drop(2) }
    kept.keepOffset(1, "a", 0)
    gate.complete(Unit)
    assertNull(scan.await())
  }

  @Test
  fun whatAnotherDeviceFoundFirstIsStillTold() = runTest {
    reading("a")
    probe("a", 10)
    kept.saw(1, Seen(8, "a"))
    has("a", 10)
    assertEquals(8, news())
  }

  @Test
  fun theNewChaptersAreCountedInOrderAndDatedByTheNewest() = runTest {
    reading("ab")
    fun dated(vararg each: Pair<Int, Int>) =
      each.joinToString(prefix = """{"chapters":[""", postfix = "]}") { (number, date) ->
        """{"url":"/c/$number","name":"Chapter $number","number":$number.0,"scanlator":null,
          "dateUpload":$date,"memo":null}"""
      }
    has("a", 4)
    // The 7 is past a missing one, and the 3 was there before.
    answers["chapters b"] = { dated(7 to 900, 5 to 200, 4 to 300, 3 to 800, 2 to 1, 1 to 1) }
    news()
    val range = sources.newOf(1, since = 3)!!
    assertEquals(listOf<Any>(4, 5, 300L), listOf(range.from, range.to, range.uploadedAt))
    assertNull(sources.newOf(1, since = 5))
    progress.value = 0
    assertNull(sources.newOf(1, since = 0))
  }

  @Test
  fun aDecisionByHandForgetsTheReach() = runTest {
    reading("a")
    val changes =
      listOf<suspend () -> Unit>(
        { kept.keepOffset(1, "a", 1) },
        { kept.keepSeason(1, Chain(Season(prequels = listOf(PREQUEL)))) },
        { kept.judge(1) { it.decide("a", Reason.Other, 5) } },
        { kept.keepManual(1, "a", ManualMatch("/m/One", "One")) },
      )
    for (change in changes) {
      kept.saw(1, Seen(9, "a"))
      kept.saw(2, Seen(9, "a"))
      change()
      assertNull(seen())
      assertEquals(Seen(9, "a"), kept.state.value.seen["2"])
    }
  }

  @Test
  fun itStaysOnThisDeviceAndIsThereAfterARestart() = runTest {
    reading("a")
    has("a", 5)
    news()
    while (files.table<Seen>("seen-reach")?.get("1") != Seen(5, "a")) settle()
    assertFalse(kept.tables.any { it.name == "seen-reach" })
    open()
    kept.loaded()
    assertEquals(Seen(5, "a"), seen())
  }
}
