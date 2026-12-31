package com.anipoex.shared.downloads

import com.anipoex.shared.sources.ChapterRow
import com.anipoex.shared.sources.SeasonPart
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class PicksTest {
  private fun row(number: Double, scanlator: String? = null, id: String = "/c/$number-$scanlator") =
    ChapterRow(id, number, "Chapter $number", "", scanlator, null)

  private val sixA = row(6.0, "Group A")
  private val sixB = row(6.0, "Group B")
  private val notice = row(-1.0, id = "/notice")

  /** Newest first, as a source lists them. */
  private val chapters =
    listOf(12, 11, 10, 9, 8, 7).map { row(it.toDouble()) } + sixA + sixB +
      listOf(5, 4, 3, 2, 1).map { row(it.toDouble()) } + notice

  private fun List<ChapterRow>.numbers() = map { it.number }

  private fun stored(vararg rows: ChapterRow) = rows.mapTo(mutableSetOf()) { chapterHash(it.id) }

  @Test
  fun nextIsTheFirstUnread() {
    assertEquals(listOf(4.0), pick(chapters, DownloadPick.Next, 3, emptySet()).numbers())
    assertEquals(emptyList(), pick(chapters, DownloadPick.Next, 12, emptySet()))
  }

  @Test
  fun aNumberIsTakenOnce() {
    assertEquals(listOf(4.0, 5.0, 6.0, 7.0, 8.0), pick(chapters, DownloadPick.Next5, 3, emptySet()).numbers())
    assertEquals(9, pick(chapters, DownloadPick.Next10, 3, emptySet()).size)
  }

  @Test
  fun theGroupBeingReadIsKept() {
    val byB = chapters.map { if (it.number in 1.0..5.0) it.copy(scanlator = "Group B") else it }
    assertEquals(sixB, pick(byB, DownloadPick.Next5, 3, emptySet()).find { it.number == 6.0 })
    assertEquals(sixA, pick(chapters, DownloadPick.Next5, 3, emptySet()).find { it.number == 6.0 })
  }

  @Test
  fun aDownloadedNumberIsSkippedInAnyGroup() {
    assertEquals(listOf(5.0), pick(chapters, DownloadPick.Next, 3, stored(row(4.0))).numbers())
    assertEquals(listOf(4.0, 5.0, 7.0, 8.0, 9.0), pick(chapters, DownloadPick.Next5, 3, stored(sixB)).numbers())
  }

  @Test
  fun aHalfChapterPastTheProgressIsUnread() {
    val listed = listOf(13.0, 12.5, 12.0).map { row(it) }
    assertEquals(listOf(12.5, 13.0), pick(listed, DownloadPick.Unread, 12, emptySet()).numbers())
  }

  @Test
  fun allHasTheReadOnesAndThenThoseWithoutANumber() {
    val older = row(-1.0, id = "/older")
    val all = pick(chapters + older, DownloadPick.All, 3, emptySet())
    assertEquals((1..12).map { it.toDouble() } + listOf(-1.0, -1.0), all.numbers())
    assertEquals(listOf("/older", "/notice"), all.takeLast(2).map { it.id })
    assertEquals(false, notice in pick(chapters, DownloadPick.Unread, 0, emptySet()))
  }

  @Test
  fun anotherSeasonsAreNotPicked() {
    val earlier = row(-1.0, id = "/p1").copy(part = SeasonPart.Earlier)
    assertEquals(listOf(row(1.0)), pick(listOf(row(1.0), earlier), DownloadPick.All, 0, emptySet()))
  }

  @Test
  fun theGroupIsThatOfTheHighestReadOrDownloaded() {
    val byA = chapters.map { if (it.number in 1.0..5.0) it.copy(scanlator = "Group A") else it }
    assertEquals("Group B", groupOf(byA, 5, stored(sixB)))
    assertEquals("Group A", groupOf(byA, 5, emptySet()))
    assertNull(groupOf(byA, 0, emptySet()))
    assertNull(groupOf(listOf(row(2.0), row(1.0, "Group A")), 2, emptySet()))
    assertNull(groupOf(listOf(row(12.5, "Group B")), 12, emptySet()))
    assertNull(groupOf(listOf(row(-1.0, "Group A")), 0, emptySet()))
  }
}
