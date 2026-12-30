package com.anipoex.shared.sources

import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.extensions.SourceManga
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest

private val PAGE = SourceManga("/m/One", "One")

class NewsTest : SourcesSetup() {
  private val files by lazy { Files(folder) }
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
  fun aScanUnderWaySaysSo() = runTest {
    known("a" to probe(12.0))
    store.scans.value = mapOf(1 to Scan(setOf("a")), 2 to Scan(setOf("a")))
    assertEquals(News(unread = 4, latest = 12.0, scanning = true), news.of(1, read = 8))
    assertEquals(News(scanning = true), news.of(2, read = 0))
  }
}
