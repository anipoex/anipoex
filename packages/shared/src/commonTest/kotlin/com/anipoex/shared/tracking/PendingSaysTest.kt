package com.anipoex.shared.tracking

import kotlin.test.Test
import kotlin.test.assertEquals

class PendingSaysTest {
  private val before = TrackingForm(status = ListStatus.Reading, progress = 12, score = 7.0)

  private fun Edits.says(form: TrackingForm? = before, add: Boolean = false) =
    Pending(this, add = add).says(form, ScoreScale.Point10)

  @Test
  fun aChangeSaysOnlyWhatIsDifferent() {
    assertEquals("Chapter 12 → 14 · Score 8", Edits(progress = 14, score = 8.0).says())
    assertEquals("Paused", Edits(status = ListStatus.Paused).says())
    assertEquals("Start date · Finish date", Edits(startedAt = FuzzyDay(2025, 1, 2), completedAt = FuzzyDay(2025, 1, 3)).says())
    assertEquals("Custom lists", Edits(lists = listOf("One")).says())
    assertEquals("Score —", Edits(score = 0.0).says())
  }

  @Test
  fun aNewOneAndARemovedOneSaySo() {
    assertEquals("Added to list · Reading", Edits(status = ListStatus.Reading).says(null, add = true))
    assertEquals("Added to list · Reading · Chapter 3", Edits(ListStatus.Reading, progress = 3).says(null, add = true))
    assertEquals("Removed from list", Pending(Edits(progress = 3), remove = true).says(before, null))
  }

  /** Its last chapter also ends the manga. */
  @Test
  fun aChapterReadSaysWhatItChanges() {
    val today = Day(2025, 6, 10)
    assertEquals("Chapter 12 → 13", Pending(read = Read(13, 40, today)).says(before.copy(startedAt = today), null))
    assertEquals(
      "Completed · Chapter 12 → 13 · Finish date",
      Pending(read = Read(13, 13, today)).says(before.copy(startedAt = today), null),
    )
  }
}
