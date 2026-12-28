package com.anipoex.shared.tracking

import com.anipoex.shared.Saved
import kotlinx.serialization.SerializationException
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** A date as AniList takes it: with no parts, it erases the one there. */
@Serializable internal data class FuzzyDay(val year: Int? = null, val month: Int? = null, val day: Int? = null)

/** A date missing any part reads as none: a picker has no day to point at. */
internal fun FuzzyDay.whole(): Day? =
  if (year != null && month in 1..12 && day != null) Day(year, month!!, day) else null

/** The fields the user changed; null is one left alone. */
@Serializable
internal data class Edits(
  val status: ListStatus? = null,
  val progress: Int? = null,
  val score: Double? = null,
  val startedAt: FuzzyDay? = null,
  val completedAt: FuzzyDay? = null,
  /** The whole set, which a save replaces. */
  val lists: List<String>? = null,
) {
  fun over(form: TrackingForm) =
    form.copy(
      status = status ?: form.status,
      progress = progress ?: form.progress,
      score = score ?: form.score,
      startedAt = if (startedAt == null) form.startedAt else startedAt.whole(),
      completedAt = if (completedAt == null) form.completedAt else completedAt.whole(),
      lists = lists ?: form.lists,
    )

  operator fun plus(later: Edits) =
    Edits(
      later.status ?: status,
      later.progress ?: progress,
      later.score ?: score,
      later.startedAt ?: startedAt,
      later.completedAt ?: completedAt,
      later.lists ?: lists,
    )
}

/** An untouched date stays out: a partial one reads as none, and would be erased. */
internal fun edits(before: TrackingForm, after: TrackingForm): Edits {
  fun date(before: Day?, after: Day?) =
    if (before == after) null else after?.let { FuzzyDay(it.year, it.month, it.day) } ?: FuzzyDay()
  return Edits(
    status = after.status.takeIf { it != before.status },
    progress = after.progress.takeIf { it != before.progress },
    score = after.score.takeIf { it != before.score },
    startedAt = date(before.startedAt, after.startedAt),
    completedAt = date(before.completedAt, after.completedAt),
    lists = after.lists.takeIf { it.toSet() != before.lists.toSet() },
  )
}

/** A change to a list entry that AniList doesn't have yet. */
@Serializable
internal data class Pending(
  val edits: Edits = Edits(),
  val remove: Boolean = false,
  /** Creates the entry; without it, one deleted elsewhere stays deleted. */
  val add: Boolean = false,
  /** AniList turned it down: it waits for the user. */
  val refused: Boolean = false,
)

/** What a new entry starts from, whatever a removed one held. */
private val FRESH = Edits(progress = 0, score = 0.0, startedAt = FuzzyDay(), completedAt = FuzzyDay(), lists = emptyList())

/** The changes one account is waiting to send, by manga, kept on the device. */
internal class PendingChanges(private val saved: Saved) {
  private var viewer: Int? = null
  var all: Map<Int, Pending> = emptyMap()
    private set

  operator fun get(manga: Int) = all[manga]

  /** Null while nobody is signed in: what an account left waiting stays its own. */
  fun open(viewer: Int?) {
    this.viewer = viewer
    all = viewer?.let { saved.read(key(it)) }?.let(::parsed).orEmpty()
  }

  fun edit(manga: Int, edits: Edits, add: Boolean) {
    val before = all[manga]
    val from = if (before?.remove == true) FRESH else before?.edits ?: Edits()
    val next = from + edits
    // The status AniList would give it, so it shows before the answer.
    val status = next.status ?: ListStatus.Reading.takeIf { add }
    set(manga, Pending(next.copy(status = status), add = add || before?.add == true))
  }

  /** [listed] is whether AniList has an entry to delete. */
  fun remove(manga: Int, listed: Boolean = true) = set(manga, if (listed) Pending(remove = true) else null)

  fun refuse(manga: Int) = set(manga, all[manga]?.copy(refused = true))

  fun retry(manga: Int) = set(manga, all[manga]?.copy(refused = false))

  fun drop(manga: Int) = set(manga, null)

  private fun set(manga: Int, pending: Pending?) {
    val viewer = viewer ?: return
    all = if (pending == null) all - manga else all + (manga to pending)
    saved.write(key(viewer), Json.encodeToString(all))
  }

  private fun key(viewer: Int) = "pending.$viewer"

  private fun parsed(text: String): Map<Int, Pending>? =
    try {
      Json.decodeFromString(text)
    } catch (_: SerializationException) {
      null
    }
}
