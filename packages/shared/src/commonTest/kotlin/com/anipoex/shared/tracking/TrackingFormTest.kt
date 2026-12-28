package com.anipoex.shared.tracking

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

private val TODAY = Day(2025, 6, 10)
private val MAY = Day(2025, 5, 4)
private val PICKED = Day(2024, 1, 2)

class TrackingFormTest {
  private val reading = TrackingForm(ListStatus.Reading, progress = 10)

  private fun TrackingForm.status(status: ListStatus, total: Int? = 245, read: ReadDates = ReadDates()) =
    withStatus(status, total, TODAY, read)

  private fun TrackingForm.progress(progress: Int, total: Int? = 245, read: ReadDates = ReadDates()) =
    withProgress(progress, total, TODAY, read)

  @Test
  fun completingFillsProgressAndDates() {
    assertEquals(
      TrackingForm(ListStatus.Completed, 245, startedAt = TODAY, completedAt = TODAY),
      reading.status(ListStatus.Completed),
    )
    assertEquals(10, reading.status(ListStatus.Completed, total = null).progress)
    assertEquals(10, reading.status(ListStatus.Completed, total = 0).progress)
  }

  @Test
  fun datesAlreadyThereStay() {
    val dated = reading.copy(startedAt = PICKED, completedAt = PICKED)
    assertEquals(dated.copy(status = ListStatus.Completed, progress = 245), dated.status(ListStatus.Completed, read = ReadDates(MAY, MAY)))
  }

  @Test
  fun aLateCompletedTakesTheLastReadsDate() {
    val late = reading.status(ListStatus.Completed, read = ReadDates(completedAt = MAY))
    assertEquals(MAY, late.completedAt)
    // Today would start the reading after it ended.
    assertNull(late.startedAt)
    assertEquals(PICKED, reading.status(ListStatus.Completed, read = ReadDates(PICKED, MAY)).startedAt)
    assertEquals(MAY, reading.progress(245, read = ReadDates(completedAt = MAY)).completedAt)
  }

  @Test
  fun leavingCompletedClearsTheFinishDate() {
    val completed = TrackingForm(ListStatus.Completed, 245, completedAt = PICKED)
    val again = completed.status(ListStatus.Paused)
    assertNull(again.completedAt)
    assertEquals(245, again.progress)
    val paused = reading.copy(status = ListStatus.Paused, completedAt = PICKED)
    assertEquals(PICKED, paused.status(ListStatus.Dropped).completedAt)
  }

  @Test
  fun readingStampsTheStart() {
    assertEquals(TODAY, TrackingForm(ListStatus.Planning).status(ListStatus.Reading).startedAt)
    assertEquals(TODAY, reading.copy(progress = 0).progress(1).startedAt)
    assertNull(reading.progress(41).startedAt)
  }

  @Test
  fun progressStaysInRange() {
    assertEquals(245, reading.progress(900).progress)
    assertEquals(0, reading.progress(-3).progress)
    assertEquals(900, reading.progress(900, total = null).progress)
  }

  @Test
  fun theLastChapterCompletesOnlyWhatIsInProgress() {
    val done = reading.progress(245)
    assertEquals(ListStatus.Completed to TODAY, done.status to done.completedAt)
    assertNull(done.startedAt)
    assertEquals(ListStatus.Dropped, reading.copy(status = ListStatus.Dropped).progress(245).status)
  }

  @Test
  fun theSheetSaysWhatElseChanges() {
    val before = TrackingForm(ListStatus.Planning)
    val after = before.status(ListStatus.Completed)
    assertEquals(
      listOf("Progress → 245/245", "Start date → Jun 10, 2025", "Finish date → Jun 10, 2025"),
      sideEffects(before, after, setOf(TrackingField.Status), 245),
    )
    assertEquals(listOf("Finish date cleared"), sideEffects(after, after.status(ListStatus.Paused), setOf(TrackingField.Status), 245))
    assertEquals(listOf("Status → Completed", "Finish date → Jun 10, 2025"), sideEffects(reading, reading.progress(245), setOf(TrackingField.Progress), 245))
  }

  @Test
  fun scoresFollowTheAccountsScale() {
    assertEquals("8.5", ScoreScale.Point10Decimal.label(8.5))
    assertEquals("9.0", ScoreScale.Point10Decimal.label(8.96))
    assertEquals("8", ScoreScale.Point10.label(8.0))
    assertEquals("—", ScoreScale.Point100.label(0.0))
  }
}
