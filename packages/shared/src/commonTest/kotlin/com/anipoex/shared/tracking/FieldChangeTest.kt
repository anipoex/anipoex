package com.anipoex.shared.tracking

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

private val TODAY = Day(2025, 6, 10)
private val MAY = Day(2025, 5, 4)

class FieldChangeTest {
  private val reading = TrackingForm(ListStatus.Reading, 10, startedAt = MAY)

  @Test
  fun aChangeSaysWhatElseItBrings() {
    val completed = reading.changeStatus(ListStatus.Completed, 24, TODAY, ReadDates())
    assertTrue(completed.ready)
    assertEquals(listOf("Progress → 24/24", "Finish date → Jun 10, 2025"), completed.effects)
    assertEquals(
      listOf("Status → Completed", "Finish date → Jun 10, 2025"),
      reading.changeProgress(24, 24, TODAY, ReadDates()).effects,
    )
    assertEquals(listOf("Finish date cleared"), completed.form.changeStatus(ListStatus.Paused, 24, TODAY, ReadDates()).effects)
  }

  @Test
  fun theSameValueIsNoChange() {
    assertFalse(reading.changeStatus(ListStatus.Reading, 24, TODAY, ReadDates()).ready)
    assertFalse(reading.changeProgress(10, 24, TODAY, ReadDates()).ready)
    assertFalse(TrackingForm().changeStatus(null, 24, TODAY, ReadDates()).ready)
  }

  @Test
  fun onlyCompletingWaitsForTheReadDates() {
    val waiting = reading.changeStatus(ListStatus.Completed, 24, TODAY, null)
    assertFalse(waiting.ready)
    assertEquals(emptyList(), waiting.effects)
    assertFalse(reading.changeProgress(24, 24, TODAY, null).ready)
    assertTrue(reading.changeStatus(ListStatus.Paused, 24, TODAY, null).ready)
    assertTrue(reading.changeProgress(11, 24, TODAY, null).ready)
    val done = reading.copy(status = ListStatus.Completed)
    assertTrue(done.changeProgress(11, 24, TODAY, null).ready)
    assertEquals(MAY, reading.changeStatus(ListStatus.Completed, 24, TODAY, ReadDates(completedAt = MAY)).form.completedAt)
  }
}
