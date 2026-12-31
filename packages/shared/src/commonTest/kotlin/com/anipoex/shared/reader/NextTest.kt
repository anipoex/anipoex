package com.anipoex.shared.reader

import com.anipoex.shared.sources.ChapterRow
import com.anipoex.shared.sources.SeasonPart
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

internal fun row(number: Double, id: String = "/c/$number", group: String? = null, part: SeasonPart = SeasonPart.This) =
  ChapterRow(id, number, "Title $id", "", group, null, part)

class NextTest {
  private val list = listOf(row(12.0), row(11.0, "/b", "B"), row(11.0, "/a", "A"), row(10.5), row(10.0, group = "A"))

  @Test
  fun theLowestHigherNumberIsNext() {
    assertEquals("/c/10.5", nextChapter(list, list[4])?.id)
    assertEquals("/c/12.0", nextChapter(list, list[1])?.id)
    assertNull(nextChapter(list, list[0]))
  }

  @Test
  fun itsGroupComesFirst() {
    assertEquals("/a", nextChapter(list, row(10.7, group = "A"))?.id)
    assertEquals("/b", nextChapter(list, row(10.7, group = "C"))?.id)
    assertEquals("/b", nextChapter(list + row(11.0, "/none"), row(10.7))?.id)
  }

  @Test
  fun withoutANumberTheRowAboveIsNext() {
    val extra = row(-1.0, "/extra")
    assertEquals("/c/10.5", nextChapter(listOf(list[3], extra, list[4]), extra)?.id)
    assertNull(nextChapter(listOf(extra), extra))
  }

  @Test
  fun continueIsTheLowestUnread() {
    assertEquals("/c/10.5", continueChapter(list, 10)?.id)
    assertEquals("/b", continueChapter(list.minus(list[3]), 10)?.id)
    assertNull(continueChapter(list, 12))
  }

  @Test
  fun aMangaWithoutNumbersStartsAtItsOldestRow() {
    val unnumbered = listOf(row(-1.0, "/new"), row(-1.0, "/old"))
    assertEquals("/old", continueChapter(unnumbered, 0)?.id)
    assertNull(continueChapter(unnumbered, 3))
  }

  @Test
  fun theSavedChapterKeepsItsPageOnlyInItsSource() {
    val chapters = listOf(row(11.0, "/c/11"), row(10.0, "/c/10", "B"))
    assertEquals(Place(chapters[1], 8, 0.4), position().place("a", chapters))
    assertEquals(Place(chapters[1], 1, 0.0), position().place("b", chapters))
  }

  @Test
  fun aChapterThatMovedOpensAtItsTop() {
    val both = listOf(row(10.0, "/new-a", "A"), row(10.0, "/new-b", "B"))
    assertEquals(Place(both[1], 1, 0.0), position(scanlator = "B").place("a", both))
    assertEquals(Place(both[0], 1, 0.0), position(scanlator = "C").place("a", both))
    assertNull(position().place("a", listOf(row(9.0))))
    assertNull(position(-1.0).place("b", listOf(row(-1.0, "/other"))))
  }

  @Test
  fun theButtonSaysWhatItOpens() {
    val chapters = listOf(row(2.0), row(1.0), row(0.5))
    fun resume(progress: Int, at: Position? = null, rows: List<ChapterRow> = chapters, source: String? = "a") =
      resume(source, rows, progress, at)
    assertEquals(Resume("Pick a source", "Pick a source"), resume(0, source = null))
    assertEquals(Resume("Start reading", "Start reading, chapter 0.5", "c.0.5", chapters[2]), resume(0))
    assertEquals(Resume("Continue", "Continue, chapter 2", "c.2", chapters[0]), resume(1))
    assertNull(resume(2))
    assertNull(resume(0, rows = emptyList()))
    val halfway = position(1.0, chapter = "/c/1.0")
    assertEquals(
      Resume("Continue", "Continue, chapter 1", "c.1", chapters[1], reading = "/c/1.0", page = "Page 8 of 40"),
      resume(0, halfway),
    )
    val extra = row(-1.0, "/extra")
    assertEquals(Resume("Start reading", "Start reading", null, extra), resume(0, rows = listOf(extra)))
  }

  @Test
  fun theTopOfAChapterSaysNoPage() {
    val chapters = listOf(row(1.0, "/c/10"))
    val top = resume("a", chapters, 0, position(1.0, page = 1, offset = 0.0))
    assertEquals(Resume("Continue", "Continue, chapter 1", "c.1", chapters[0]), top)
  }
}
