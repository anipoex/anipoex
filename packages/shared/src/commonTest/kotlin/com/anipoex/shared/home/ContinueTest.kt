package com.anipoex.shared.home

import com.anipoex.shared.detail.Chain
import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.extensions.SourceManga
import com.anipoex.shared.library.Entry
import com.anipoex.shared.library.Work
import com.anipoex.shared.reader.Position
import com.anipoex.shared.reader.Positions
import com.anipoex.shared.sources.NewsReader
import com.anipoex.shared.sources.Probe
import com.anipoex.shared.sources.Season
import com.anipoex.shared.sources.SourceMatch
import com.anipoex.shared.sources.SourceStore
import com.anipoex.shared.sources.SourcesSetup
import com.anipoex.shared.sources.StoredChapters
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.TrackingForm
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest

internal fun listed(
  id: Int,
  read: Int,
  status: ListStatus = ListStatus.Reading,
  score: Double = 0.0,
  updated: Int = 1,
) =
  Entry(
    Work(id, "Manga $id", null, null, null, 40, null, null, null, emptyList(), emptyList()),
    TrackingForm(status = status, progress = read, score = score),
    key = id,
    updatedAt = updated,
    createdAt = 1,
  )

class ContinueTest : SourcesSetup() {
  private lateinit var store: SourceStore
  private lateinit var continues: ContinueReading
  private val positions by lazy { Positions(notes) { 1 } }
  private var reading = emptyList<Entry>()

  private suspend fun TestScope.known(vararg entries: Entry) {
    store = SourceStore(notes, files, backgroundScope)
    store.loaded()
    val news = NewsReader(store, files, installed, backgroundScope)
    reading = entries.toList()
    continues = ContinueReading({ reading }, news::of, store, files, positions) { 1 }
  }

  private fun page(manga: Int) = SourceManga("/m/$manga", "Manga $manga")

  /** Source a is chosen and has chapters 1 to [latest], the last one put up at [date]. */
  private suspend fun source(
    manga: Int,
    latest: Int,
    date: Long = 1,
    stored: Boolean = true,
    at: SourceManga = page(manga),
    seen: Long = 1,
  ) {
    store.record(manga, "a", Probe("", "", latest.toDouble(), latest, matched = true, errored = false, updatedAt = seen))
    store.keepMatch(manga, SourceMatch("a", page(manga), pending = false).toJson())
    val list =
      (latest downTo 1).map { Chapter("/$manga/$it", "Chapter $it", it.toDouble(), dateUpload = date - latest + it) }
    if (stored) files.keep(manga, "a", StoredChapters(at, list))
  }

  private fun position(manga: Int, number: Int, page: Int = 3) =
    positions.keep(manga, Position("a", "/$manga/$number", number.toDouble(), page = page, pages = 9))

  private suspend fun ids() = continues.cards().map { it.manga.id }

  @Test
  fun itGoesOnAtTheFirstUnreadChapter() = runTest {
    known(listed(1, read = 5))
    source(1, latest = 8)
    val card = continues.cards().single()
    assertEquals("/1/6", card.chapter?.id)
    assertEquals(3, card.manga.unread)
    assertEquals("Continue chapter 6", card.action)
    assertEquals("Manga 1, 5 of 40 chapters read, 3 unread, continue chapter 6", card.spoken)
  }

  @Test
  fun theNewestUploadGoesFirst() = runTest {
    known(listed(1, read = 5), listed(2, read = 5, ListStatus.Rereading), listed(3, read = 5))
    source(1, latest = 8, date = 100)
    source(2, latest = 8, date = 300)
    source(3, latest = 8, date = 200)
    assertEquals(listOf(2, 3, 1), ids())
  }

  @Test
  fun withNothingToReadOrNotStartedItIsNotThere() = runTest {
    known(listed(1, read = 8), listed(2, read = 0), listed(3, read = 5), listed(4, read = 5))
    source(1, latest = 8)
    source(2, latest = 8)
    store.keepMatch(3, SourceMatch("a", null, pending = false).toJson())
    assertEquals(emptyList(), ids())
  }

  @Test
  fun aChapterHalfReadCountsWithNothingElse() = runTest {
    known(listed(1, read = 7), listed(2, read = 0), listed(3, read = 8))
    listOf(1, 2, 3).forEach { source(it, latest = 8, date = it.toLong()) }
    position(1, 8)
    position(2, 1)
    // Read since, on another device.
    position(3, 8)
    val cards = continues.cards()
    assertEquals(listOf(2 to "/2/1", 1 to "/1/8"), cards.map { it.manga.id to it.chapter?.id })
  }

  @Test
  fun aPageLeftInAChapterTheSourceLacksDoesNotCount() = runTest {
    known(listed(1, read = 8), listed(2, read = 5))
    source(1, latest = 8)
    source(2, latest = 8)
    positions.keep(1, Position("a", "/gone", 40.0, page = 3, pages = 9))
    positions.keep(2, Position("a", "/gone", 40.0, page = 3, pages = 9))
    assertEquals(listOf(2 to "/2/6"), continues.cards().map { it.manga.id to it.chapter?.id })
  }

  @Test
  fun thePageItWasLeftAtGoesBeforeTheFirstUnread() = runTest {
    known(listed(1, read = 5))
    source(1, latest = 8)
    position(1, 7)
    assertEquals("/1/7", continues.cards().single().chapter?.id)
  }

  /** This device got what is new by sync, but not the list. */
  @Test
  fun withoutItsListOnlyThePageOpens() = runTest {
    known(listed(1, read = 5), listed(2, read = 5))
    source(1, latest = 8, stored = false)
    source(2, latest = 8, at = SourceManga("/m/another", "Another"))
    val cards = continues.cards()
    assertEquals(listOf(null, null), cards.map { it.chapter })
    assertEquals("Open details", cards.first().action)
    assertEquals(3, cards.first().manga.unread)
  }

  @Test
  fun anotherSeasonsUploadDoesNotBringItForward() = runTest {
    known(listed(1, read = 5), listed(2, read = 2))
    source(1, latest = 8, date = 90)
    // The page goes on into the sequel after chapter 5, put up at 85.
    store.keepSeason(2, Chain(Season(chapters = 5, sequel = true)))
    source(2, latest = 20, date = 100)
    assertEquals(listOf(1, 2), ids())
  }

  @Test
  fun whatChangesIsReadAgain() = runTest {
    known(listed(1, read = 5))
    source(1, latest = 8)
    assertEquals("/1/6", continues.cards().single().chapter?.id)
    reading = listOf(listed(1, read = 6))
    assertEquals("/1/7", continues.cards().single().chapter?.id)
    source(1, latest = 9, seen = 5)
    reading = listOf(listed(1, read = 8))
    assertEquals("/1/9", continues.cards().single().chapter?.id)
    reading = emptyList()
    assertNull(continues.cards().singleOrNull())
  }
}
