package com.anipoex.shared.trackers

import com.anipoex.shared.Saved
import com.anipoex.shared.tracking.TrackingForm
import kotlin.time.Clock
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.updateAndGet
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

private const val WAITING = "mangaupdates-sends"
private const val SENT = "mangaupdates-sent"

/** In place of when it was sent: what the site holds was never compared with it. */
private const val UNSETTLED = 0L

/** A save to send: what changed, as its values are read when it goes. */
@Serializable
internal data class Send(
  /** Later than the one it replaces, which is how a sender tells them apart. */
  val at: Long,
  /** The one linked then: a removed manga no longer says which. */
  val series: String,
  /** The user lowered the progress, so the site's may go down too. */
  val lower: Boolean = false,
  val score: Boolean = false,
  val remove: Boolean = false,
  /** New to the user's list here: what the site has already isn't replaced. */
  val added: Boolean = false,
  /** Of a removed one, which nothing here can name any more. */
  val title: String? = null,
  /** Why the site refused it: it waits for the user. */
  val error: String? = null,
)

/** The saves the site doesn't have yet, by manga, kept on this device. */
internal class Sends(
  private val saved: Saved,
  private val links: TrackerLinks,
  private val signedIn: () -> Boolean,
  private val now: () -> Long = { Clock.System.now().toEpochMilliseconds() },
) {
  private val mutableWaiting = MutableStateFlow(stored<Send>(WAITING))
  val waiting: StateFlow<Map<Int, Send>> = mutableWaiting

  private val mutableSent = MutableStateFlow(stored<Long>(SENT))

  /** When the last one of each got there, in ms. */
  val sent: StateFlow<Map<Int, Long>> = mutableSent

  /** AniList has the change, from [before] to [after]; null is on no list. */
  fun landed(manga: Int, title: String?, before: TrackingForm?, after: TrackingForm?) {
    if (after?.status == null) {
      if (before?.status != null) queue(manga, remove = true, title = title)
      return
    }
    val from = before ?: TrackingForm()
    val score = after.score != from.score
    if (after.status == from.status && after.progress == from.progress && !score) return
    queue(manga, lower = after.progress < from.progress, score = score, added = from.status == null)
  }

  fun queue(
    manga: Int,
    lower: Boolean = false,
    score: Boolean = false,
    added: Boolean = false,
    remove: Boolean = false,
    title: String? = null,
    series: String? = links[manga],
  ) {
    if (series == null || !signedIn()) return
    val before = waiting.value[manga]
    val unsettled = isUnsettled(manga)
    // Never sent, so what the site holds of it isn't ours to remove.
    if (remove && unsettled) return discard(manga)
    // Another manga's removal of the series would take off what this one saves.
    val replaced = if (remove) emptySet() else removalsOf(series) - manga
    if (replaced.isNotEmpty()) sent { it - manga }
    // After a removal it starts from what it has now, with nothing to compare.
    val back = before?.remove == true || replaced.isNotEmpty()
    val at = maxOf(now(), (before?.at ?: 0) + 1)
    val next =
      if (remove) Send(at, series, remove = true, title = title)
      else
        Send(
          at,
          series,
          lower = lower || before?.lower == true || back,
          score = score || before?.score == true,
          added = !back && (unsettled || (before == null && added)),
        )
    waiting { it - replaced + (manga to next) }
  }

  /** The manga whose waiting removal takes [series] off the site's list. */
  fun removalsOf(series: String): Set<Int> =
    waiting.value.filterValues { it.remove && it.series == series }.keys

  /** Whether removing any of [manga] here changes the site's list. */
  fun leaves(manga: Set<Int>) = signedIn() && manga.any { links[it] != null && !isUnsettled(it) }

  private fun isUnsettled(manga: Int) = waiting.value[manga]?.added == true || sent.value[manga] == UNSETTLED

  /** From here on, what the site holds of it is this device's. */
  fun settle(manga: Int) {
    waiting { all -> all[manga]?.let { all + (manga to it.copy(added = false)) } ?: all }
    sent { it - manga }
  }

  /** The site has [send]. One made meanwhile still waits. */
  fun done(manga: Int, send: Send) {
    sent { if (send.remove) it - manga else it + (manga to now()) }
    drop(manga, send)
  }

  /** There is nothing left of [send] to do. */
  fun drop(manga: Int, send: Send) = waiting { if (it[manga]?.at == send.at) it - manga else it }

  fun fail(manga: Int, send: Send, error: String) = waiting { all ->
    all[manga]?.takeIf { it.at == send.at }?.let { all + (manga to it.copy(error = error)) } ?: all
  }

  fun retry(manga: Int) = waiting { all -> all[manga]?.let { all + (manga to it.copy(error = null)) } ?: all }

  /** An unsettled one stays so, and its next save compares again. */
  fun discard(manga: Int) {
    if (waiting.value[manga]?.added == true) sent { it + (manga to UNSETTLED) }
    waiting { it - manga }
  }

  /** For a new link. */
  fun forget(manga: Int) {
    waiting { it - manga }
    sent { it - manga }
  }

  /** For a new account. */
  fun forget() {
    waiting { emptyMap() }
    sent { emptyMap() }
  }

  private fun waiting(change: (Map<Int, Send>) -> Map<Int, Send>) =
    saved.write(WAITING, Json.encodeToString(mutableWaiting.updateAndGet(change)))

  private fun sent(change: (Map<Int, Long>) -> Map<Int, Long>) =
    saved.write(SENT, Json.encodeToString(mutableSent.updateAndGet(change)))

  private inline fun <reified T> stored(key: String): Map<Int, T> =
    try {
      saved.read(key)?.let { Json.decodeFromString<Map<Int, T>>(it) }.orEmpty()
    } catch (_: IllegalArgumentException) {
      emptyMap()
    }
}
