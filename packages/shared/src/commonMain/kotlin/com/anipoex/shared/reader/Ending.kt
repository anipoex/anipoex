package com.anipoex.shared.reader

import com.anipoex.shared.tracking.Day
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.ReadDates
import com.anipoex.shared.tracking.TrackingForm
import com.anipoex.shared.tracking.sideEffects
import kotlin.math.floor

/** Said under the last page, of what reading it saves. */
data class Ending(
  val step: Step,
  /** "Progress → 12/40", a line each. */
  val changes: List<String>,
  /** AniList doesn't have it yet. */
  val onDevice: Boolean = false,
) {
  /** [Confirm]: the manga is on no list, and saving would add it. */
  enum class Step { Confirm, Saving, Saved }

  val title
    get() =
      when (step) {
        Step.Confirm -> "Not in your AniList list"
        Step.Saving -> "Saving to AniList…"
        Step.Saved -> if (onDevice) "Saved on this device" else "Saved to AniList"
      }

  val spokenUndo
    get() = if (onDevice) "Undo the save on this device" else "Undo the AniList save"
}

/** What finishing a chapter does to the entry. */
internal class ReadingSave(
  val before: TrackingForm,
  val after: TrackingForm,
  val listed: Boolean,
  val changes: List<String>,
)

/** Null when progress wouldn't rise: a re-read, or a chapter without a number. */
internal fun readingSave(entry: TrackingForm?, number: Double, total: Int?, today: Day): ReadingSave? {
  val read = floor(number).toInt()
  if (read <= (entry?.progress ?: 0)) return null
  val before = entry ?: TrackingForm()
  val listed = before.status != null
  val base = if (listed) before else before.withStatus(ListStatus.Reading, total, today, ReadDates())
  val after = base.withProgress(read, total, today, ReadDates())
  val changes = sideEffects(before, after, null, total)
  return if (changes.isEmpty()) null else ReadingSave(before, after, listed, changes)
}
