package com.anipoex.shared.tracking

import com.anipoex.shared.anilist.graphql.type.MediaListStatus

enum class ListStatus(val label: String, internal val raw: MediaListStatus) {
  Reading("Reading", MediaListStatus.CURRENT),
  Planning("Planning", MediaListStatus.PLANNING),
  Completed("Completed", MediaListStatus.COMPLETED),
  Paused("Paused", MediaListStatus.PAUSED),
  Dropped("Dropped", MediaListStatus.DROPPED),
  Rereading("Rereading", MediaListStatus.REPEATING);

  /** Of its [com.anipoex.shared.library.MangaList]. */
  val key: String
    get() = raw.rawValue

  internal companion object {
    fun of(raw: MediaListStatus?) = entries.find { it.raw == raw }
  }
}

enum class TrackingField { Status, Progress, Score, StartedAt, CompletedAt, Lists }

/** When the user's activity says a manga was read. */
data class ReadDates(val startedAt: Day? = null, val completedAt: Day? = null)

/** A list entry as the tracking sheet edits it. */
data class TrackingForm(
  /** Null while the manga is on no list. */
  val status: ListStatus? = null,
  val progress: Int = 0,
  /** In the account's [ScoreScale]; 0 is no score. */
  val score: Double = 0.0,
  val startedAt: Day? = null,
  val completedAt: Day? = null,
  /** Times it was read again: only read. */
  val repeat: Int = 0,
  /** The custom lists holding it, by name. */
  val lists: List<String> = emptyList(),
) {
  /** [read] dates a Completed marked long after the last chapter. */
  fun withStatus(status: ListStatus, total: Int?, today: Day, read: ReadDates): TrackingForm =
    when {
      status == ListStatus.Reading -> copy(status = status, startedAt = startedAt ?: today).leaving()
      status == ListStatus.Completed ->
        copy(
          status = status,
          progress = total?.takeIf { it > 0 } ?: progress,
          // Today can't start a reading that ended earlier.
          startedAt = startedAt ?: read.startedAt ?: today.takeIf { read.completedAt == null },
          completedAt = completedAt ?: read.completedAt ?: today,
        )
      else -> copy(status = status).leaving()
    }

  fun withProgress(progress: Int, total: Int?, today: Day, read: ReadDates): TrackingForm {
    val last = total?.takeIf { it > 0 }
    val next = progress.coerceIn(0, last ?: Int.MAX_VALUE)
    // Further in, today would invent a day the user no longer knows.
    val started = if (this.progress == 0 && next > 0) startedAt ?: today else startedAt
    val moved = copy(progress = next, startedAt = started)
    // A paused or dropped one is only being corrected.
    return if (next == last && (status == ListStatus.Reading || status == ListStatus.Planning))
      moved.copy(status = ListStatus.Completed, completedAt = completedAt ?: read.completedAt ?: today)
    else moved
  }

  /** Completed stamped the finish date, so it takes it along. */
  private fun TrackingForm.leaving() =
    if (this@TrackingForm.status == ListStatus.Completed) copy(completedAt = null) else this
}

/** A new value for one field, before it is confirmed. */
class FieldChange internal constructor(before: TrackingForm, val form: TrackingForm, field: TrackingField, total: Int?, read: ReadDates?) {
  /** Completing while the read dates still load would save today's. */
  val ready: Boolean =
    when (field) {
      TrackingField.Status -> form.status != before.status
      else -> form.progress != before.progress
    } && (read != null || form.status != ListStatus.Completed || before.status == ListStatus.Completed)

  /** What it changes in the other fields. */
  val effects: List<String> = if (ready) sideEffects(before, form, field, total) else emptyList()
}

/** Without [read], they are still loading. */
fun TrackingForm.changeStatus(status: ListStatus?, total: Int?, today: Day, read: ReadDates?): FieldChange {
  val after = status?.let { withStatus(it, total, today, read ?: ReadDates()) } ?: this
  return FieldChange(this, after, TrackingField.Status, total, read)
}

/** Without [read], they are still loading. */
fun TrackingForm.changeProgress(progress: Int, total: Int?, today: Day, read: ReadDates?): FieldChange =
  FieldChange(this, withProgress(progress, total, today, read ?: ReadDates()), TrackingField.Progress, total, read)

/** What changed, but for the [field] the user is on. */
internal fun sideEffects(before: TrackingForm, after: TrackingForm, field: TrackingField?, total: Int?): List<String> {
  fun date(label: String, before: Day?, after: Day?) =
    if (before == after) null else after?.let { "$label → ${it.label}" } ?: "$label cleared"
  return listOfNotNull(
    after.status?.takeIf { field != TrackingField.Status && it != before.status }?.let { "Status → ${it.label}" },
    "Progress → ${after.progress}${total?.takeIf { it > 0 }?.let { "/$it" }.orEmpty()}"
      .takeIf { field != TrackingField.Progress && after.progress != before.progress },
    date("Start date", before.startedAt, after.startedAt),
    date("Finish date", before.completedAt, after.completedAt),
  )
}
