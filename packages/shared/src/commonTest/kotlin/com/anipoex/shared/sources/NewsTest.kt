package com.anipoex.shared.sources

import com.anipoex.shared.detail.Chain
import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.extensions.SourceManga
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertSame
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest

private val PAGE = SourceManga("/m/One", "One")

class NewsTest : SourcesSetup() {
  private lateinit var store: SourceStore
  private lateinit var news: NewsReader

  /** The probes are of manga 1. */
  private suspend fun TestScope.known(vararg probes: Pair<String, Probe>) {
    store = SourceStore(notes, files, backgroundScope)
    news = NewsReader(store, files, installed, backgroundScope)
    for ((source, probe) in probes) store.record(1, source, probe)
  }

  private fun probe(latest: Double, vararg gaps: Int, matched: Boolean = true, errored: Boolean = false) =
    Probe("", "", latest, latest.toInt(), matched, errored, gaps.toList().ifEmpty { null }, updatedAt = 1)

  private fun choose(source: String, page: SourceManga? = PAGE) =
    store.keepMatch(1, SourceMatch(source, page, pending = false).toJson())

  @Test
  fun theChosenSourceSaysWhatIsNew() = runTest {
    known("a" to probe(12.5), "b" to probe(12.9))
    choose("a")
    assertEquals(News(unread = 4, latest = 12.5), news.of(1, read = 8))
    assertEquals(News(unread = 0, latest = 12.5), news.of(1, read = 12), "a half isn't a chapter")
    assertEquals(News(unread = 0, latest = 12.5), news.of(1, read = 30))
  }

  @Test
  fun aGapStopsTheCount() = runTest {
    known("a" to probe(20.0, 11, 15))
    choose("a")
    assertEquals(News(unread = 2, latest = 20.0), news.of(1, read = 8))
    assertEquals(News(unread = 3, latest = 20.0), news.of(1, read = 11))
  }

  @Test
  fun withNothingChosenTheBestReadableOneCounts() = runTest {
    known("a" to probe(9.0), "b" to probe(12.0), "z" to probe(15.0), "c" to probe(40.0, errored = true))
    store.judge(1) { it.decide("z", Reason.Numbers, 1) }
    assertEquals(News(unread = 4, latest = 12.0), news.of(1, read = 8))
  }

  @Test
  fun nothingIsSaidOfWhatIsNotKnown() = runTest {
    known("a" to probe(12.0), "b" to probe(0.0, matched = false))
    assertEquals(News(), news.of(2, read = 0))
    store.keepMatch(1, DESELECTED)
    assertEquals(News(), news.of(1, read = 8), "the user wants none")
    choose("a", page = null)
    assertEquals(News(), news.of(1, read = 8), "no match in the chosen one")
    choose("b")
    assertEquals(News(), news.of(1, read = 8), "never read")
  }

  @Test
  fun anotherInstalledSourceCanBeAhead() = runTest {
    known("a" to probe(12.0), "b" to probe(14.0), "gone" to probe(20.0))
    choose("a")
    assertEquals(News(unread = 0, ahead = 2, latest = 12.0), news.of(1, read = 12))
    assertEquals(News(unread = 0, ahead = 1, latest = 12.0), news.of(1, read = 13), "past the progress too")
    store.judge(1) { it.decide("b", Reason.Other, 1) }
    assertEquals(News(unread = 0, latest = 12.0), news.of(1, read = 12))
  }

  @Test
  fun afterAFailedReadTheKeptListCounts() = runTest {
    known("a" to probe(0.0, matched = false, errored = true))
    val list = listOf(3, 2, 1).map { Chapter("/c/$it", "Chapter $it", it.toDouble()) }
    files.keep(1, "a", StoredChapters(PAGE, list))
    choose("a")
    news.changes.first { news.of(1, read = 1).unread != null }
    assertEquals(News(unread = 2, latest = 3.0), news.of(1, read = 1))
    choose("a", PAGE.copy(url = "/m/another"))
    news.changes.first { news.of(1, read = 1).unread == null }
  }

  @Test
  fun aSeasonCountsFromItsOwnFirstChapter() = runTest {
    known("a" to probe(15.0), "b" to probe(20.0).copy(offset = 0, unsure = true))
    store.keepSeason(1, Chain(Season(chapters = 5, prequels = listOf(Prequel(9, listOf("Zero"), 10)))))
    choose("a")
    assertEquals(News(), news.of(1, read = 0), "counted before anyone knew of the prequel")
    store.record(1, "a", probe(5.0).copy(offset = 10))
    assertEquals(News(unread = 5, latest = 5.0), news.of(1, read = 0), "nor is one in doubt ahead")
    store.keepOffset(1, "a", 12)
    assertEquals(News(), news.of(1, read = 0), "counted with another offset")
    files.keep(1, "a", StoredChapters(PAGE, (15 downTo 1).map { Chapter("/c/$it", "Chapter $it", it.toDouble()) }))
    store.record(1, "a", probe(0.0, matched = false, errored = true))
    until { news.of(1, read = 0).unread == 3 }
    store.keepOffset(1, "a", null)
    until { news.of(1, read = 0).unread == 5 }
  }

  @Test
  fun aScanUnderWaySaysSo() = runTest {
    known("a" to probe(12.0))
    store.scans.value = mapOf(1 to Scan(setOf("a")), 2 to Scan(setOf("a")))
    assertEquals(News(unread = 4, latest = 12.0, scanning = true), news.of(1, read = 8))
    assertEquals(News(scanning = true), news.of(2, read = 0))
  }

  /** The library asks for every manga each time one of them changes. */
  @Test
  fun whatDidNotChangeIsAnsweredFromMemory() = runTest {
    known("a" to probe(12.0), "b" to probe(20.0))
    choose("a")
    until { news.of(1, read = 8).ahead == 8 }
    val first = news.of(1, read = 8)
    store.record(2, "a", probe(3.0))
    assertSame(first, news.of(1, read = 8))
    assertEquals(2, news.of(1, read = 10).unread)
    val all = installed.value
    installed.value = all.take(1)
    until { news.of(1, read = 10).ahead == 0 }
    installed.value = all
    until { news.of(1, read = 10).ahead == 8 }
    store.judge(1) { it.decide("b", Reason.Other, 1) }
    assertEquals(0, news.of(1, read = 10).ahead)
    store.record(1, "a", probe(13.0))
    assertEquals(3, news.of(1, read = 10).unread)
    choose("b")
    assertEquals(10, news.of(1, read = 10).unread)
  }

  /** The library filters its whole list on each. */
  @Test
  fun aBurstOfAnswersIsToldOnceAndTheLastIsNeverLost() = runTest {
    known("a" to probe(1.0))
    choose("a")
    val told = mutableListOf<Int?>()
    backgroundScope.launch { news.changes.collect { told += news.of(1, read = 0).unread } }
    delay(2.seconds)
    told.clear()
    repeat(20) {
      store.record(1, "a", probe(it + 1.0))
      delay(10.milliseconds)
    }
    delay(2.seconds)
    assertTrue(told.size <= 2, "$told")
    assertEquals(20, told.last())
  }
}
