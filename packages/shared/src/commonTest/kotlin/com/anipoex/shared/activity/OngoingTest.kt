package com.anipoex.shared.activity

import com.anipoex.shared.downloads.DownloadStep
import com.anipoex.shared.downloads.QueueState
import com.anipoex.shared.downloads.QueuedChapter
import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.notices.Opening
import com.anipoex.shared.sources.QueuedManga
import com.anipoex.shared.sources.ReadingRun
import com.anipoex.shared.sources.Scan
import com.anipoex.shared.sources.ScanProgress
import com.anipoex.shared.sources.SourceMark
import com.anipoex.shared.sources.SourceStep
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

/** What is said outside the app of what goes on. */
class OngoingTest {
  private var tally = Tally()

  private fun scan(done: Int, total: Int, all: Boolean = true) =
    Scan(
      progress = ScanProgress(done, total).takeIf { all },
      marks =
        (1..total).associate {
          "$it" to SourceMark("Source $it", if (it <= done) SourceStep.NoMatch else SourceStep.Scanning)
        },
    )

  private fun chapter(number: Int, step: DownloadStep = DownloadStep.Queued) =
    QueuedChapter(5, "Title", "a", "Source A", Chapter("/$number", "", number.toDouble()), step)

  private fun Underway.said() = ongoing(tally) { Named("Manga $it", "cover $it") }

  private fun downloads(
    vararg items: QueuedChapter,
    paused: Boolean = false,
    offline: Boolean = false,
    suspended: Boolean = false,
    done: Int = 0,
  ): Underway {
    val queue = QueueState(items.toList(), paused, offline, suspended, done)
    tally = tally.next(queue)
    val running = items.filter { it.step == DownloadStep.Running }
    return Underway(queue = queue, progress = running.associate { it.key to 0.5 })
  }

  @Test
  fun withNothingOnNothingIsSaid() {
    assertEquals(emptyList(), Underway().said())
    assertEquals(emptyList(), downloads(chapter(1, DownloadStep.Failed), chapter(2, DownloadStep.Paused)).said())
  }

  @Test
  fun aReadingScanSaysItsMangaAndPlace() {
    val run =
      ReadingRun(
        startedAt = 5,
        queue = listOf(QueuedManga(1, 1, running = true), QueuedManga(2, 2, running = true), QueuedManga(3, 3)),
        done = 1,
        withNew = setOf(9, 8),
      )
    val said = Underway(scans = mapOf(1 to scan(10, 12), 2 to scan(3, 12)), run = run, reading = true).said().single()
    assertEquals(Work.Scan, said.work)
    assertEquals("Manga 2", said.title)
    assertEquals("cover 2", said.cover)
    assertEquals("Scanning 3 of 12 sources", said.text)
    assertEquals("Reading · 3 of 4 · 2 with new chapters", said.note)
    assertEquals(0.25, said.progress)
    assertEquals("Stop", said.action)
    assertEquals(Opening.Activity(ActivityFilter.Scans).link, said.link)
  }

  @Test
  fun beforeItsFirstMangaItSaysReading() {
    val said = Underway(reading = true).said().single()
    assertEquals("Reading" to "Checking sources", said.title to said.text)
    assertNull(said.note)
    assertEquals(0.0, said.progress)
  }

  @Test
  fun aScanOfOneMangaOpensIt() {
    val said = Underway(scans = mapOf(7 to scan(3, 12))).said().single()
    assertEquals("Manga 7" to "Scanning 3 of 12 sources", said.title to said.text)
    assertNull(said.note)
    assertEquals(0.25, said.progress)
    assertEquals(Opening.Manga(7).link, said.link)
  }

  @Test
  fun severalScansAreOne() {
    val said = Underway(scans = mapOf(7 to scan(3, 12), 8 to scan(3, 4))).said().single()
    assertEquals("2 manga" to "Scanning 6 of 16 sources", said.title to said.text)
    assertNull(said.cover)
    assertEquals(Opening.Activity(ActivityFilter.Scans).link, said.link)
  }

  @Test
  fun aSourceReadAgainIsNamed() {
    val said = Underway(scans = mapOf(7 to scan(0, 2, all = false))).said().single()
    assertEquals("Scanning Source 1, Source 2", said.text)
    assertNull(said.progress)
  }

  @Test
  fun downloadsSayTheirChapterAndCount() {
    downloads(chapter(0, DownloadStep.Failed), chapter(1), chapter(2), done = 4)
    downloads(chapter(0, DownloadStep.Failed), chapter(1), chapter(2), done = 5)
    val now = downloads(chapter(3), chapter(2, DownloadStep.Running), chapter(1, DownloadStep.Failed), done = 6)
    val said = now.said().single()
    assertEquals("Title · Chapter 2", said.title)
    assertEquals("2 of 5 downloaded", said.text)
    assertEquals(0.5, said.progress)
    assertEquals("Pause", said.action)
    assertEquals(Opening.Activity(ActivityFilter.Downloads).link, said.link)
    assertEquals("2 chapters downloaded · 1 failed", tally.ended())
  }

  @Test
  fun theWholeOfTheDownloadsIsNotTheirChapters() {
    downloads(chapter(1, DownloadStep.Running), chapter(2), done = 3)
    val said = downloads(chapter(2, DownloadStep.Running), done = 4).said().single()
    assertEquals(0.5, said.progress)
    assertEquals(0.75, said.whole)
  }

  @Test
  fun aFailedOneTriedAgainNoLongerCounts() {
    downloads(chapter(1), done = 0)
    downloads(chapter(1, DownloadStep.Failed))
    assertEquals("1 failed", tally.ended())
    downloads(chapter(1, DownloadStep.Running))
    assertNull(tally.ended())
    downloads(done = 1)
    assertEquals("1 chapter downloaded", tally.ended())
  }

  @Test
  fun thoseFailedBeforeCountOnlyIfTheyFailAgain() {
    downloads(chapter(1, DownloadStep.Failed), chapter(2))
    assertNull(tally.ended())
    downloads(chapter(1), chapter(2))
    downloads(chapter(1, DownloadStep.Failed), chapter(2))
    assertEquals("1 failed", tally.ended())
  }

  @Test
  fun aPausedChapterDoesNotHideHowTheRestEnded() {
    val ends = mutableListOf<String>()
    val counting = Counting { ends += it }
    val paused = chapter(1, DownloadStep.Paused)
    counting.take(QueueState(listOf(paused, chapter(2), chapter(3)), done = 4))
    counting.take(QueueState(listOf(paused, chapter(3)), done = 5))
    assertEquals(emptyList(), ends)
    counting.take(QueueState(listOf(paused), done = 6))
    assertEquals(listOf("2 chapters downloaded"), ends)
    // Resumed later, those don't count again.
    assertEquals(0, counting.take(QueueState(listOf(chapter(1)), done = 6)).done)
    counting.take(QueueState(done = 7))
    assertEquals(listOf("2 chapters downloaded", "1 chapter downloaded"), ends)
  }

  @Test
  fun pausedNothingGoesOn() {
    assertEquals(emptyList(), downloads(chapter(1), paused = true).said())
    assertEquals(emptyList(), downloads(chapter(1), suspended = true).said())
  }

  @Test
  fun offlineTheDownloadsStillGoOn() {
    assertEquals("Waiting for a connection", downloads(chapter(1), offline = true).said().single().text)
  }

  @Test
  fun aScanGoesFirst() {
    val both = downloads(chapter(1)).copy(scans = mapOf(7 to scan(3, 12)))
    assertEquals(listOf(Work.Scan, Work.Downloads), both.said().map { it.work })
    assertTrue(Work.Downloads.link.endsWith("Downloads"))
  }
}
