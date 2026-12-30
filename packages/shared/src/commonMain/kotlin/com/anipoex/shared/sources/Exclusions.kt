package com.anipoex.shared.sources

import kotlin.time.Duration.Companion.days
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable

private val RECHECKED_AFTER = 7.days.inWholeMilliseconds

/** Why a source is left out for a manga. [key] is the Expo app's, which it syncs. */
enum class Reason(internal val key: String, val menu: String, val badge: String, val tone: Tone) {
  Behind("outdated", "Behind / outdated", "behind", Tone.Info),
  Numbers("bad-numbering", "Wrong chapter numbers", "bad numbers", Tone.Warning),
  NoMatch("not-matched", "No match", "no match", Tone.Warning),
  Error("error-found", "Fetch error", "error", Tone.Bad),
  Other("other", "Other", "manual", Tone.Neutral),
}

internal fun reasonOf(key: String) = Reason.entries.find { it.key == key } ?: Reason.Other

/** With [deletedAt] it was removed: kept, so the removal can sync. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
internal data class Exclusion(
  val reason: String,
  val updatedAt: Long,
  @EncodeDefault(EncodeDefault.Mode.NEVER) val deletedAt: Long? = null,
)

/** The user decided this source by hand, so no scan does. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
internal data class Pin(val updatedAt: Long, @EncodeDefault(EncodeDefault.Mode.NEVER) val deletedAt: Long? = null)

/** What was decided about each source of a manga. */
internal data class Judged(val excluded: Map<String, Exclusion> = emptyMap(), val pins: Map<String, Pin> = emptyMap()) {
  fun excludes(source: String) = excluded[source]?.live == true

  fun byHand(source: String) = pins[source]?.live == true

  /** By hand; a null [reason] takes it back in. */
  fun decide(source: String, reason: Reason?, now: Long): Judged {
    val next = if (reason != null) Exclusion(reason.key, now) else excluded[source]?.removed(now)
    return Judged(if (next == null) excluded else excluded + (source to next), pins + (source to Pin(now)))
  }

  /** The next read decides it, not the user. */
  fun unpin(source: String, now: Long) = if (byHand(source)) copy(pins = pins + (source to Pin(now, now))) else this

  /** After a read of [source] found [probe]; [before] is what the last one did. */
  fun judge(source: String, probe: Probe, before: Probe?, read: Int, chosen: String?, now: Long): Judged {
    if (byHand(source)) return this
    val fault = probe.fault(read)
    val out = excluded[source]?.takeIf { it.live }
    val next =
      when {
        fault == null -> out?.removed(now)
        out != null -> Exclusion(fault.key, probe.updatedAt)
        // The chosen one may lag or fail for now; without the manga it has nothing to read.
        source == chosen && fault != Reason.NoMatch -> null
        fault == Reason.Error && before?.errored != true -> null
        else -> Exclusion(fault.key, probe.updatedAt)
      }
    return if (next == null) this else copy(excluded = excluded + (source to next))
  }

  /** Those a scan left out long enough ago to look again. */
  fun expired(now: Long): Set<String> =
    excluded.filter { (source, it) -> it.live && !byHand(source) && now - it.updatedAt >= RECHECKED_AFTER }.keys

  fun withoutAuto(now: Long) =
    copy(excluded = excluded.mapValues { (source, it) -> if (it.live && !byHand(source)) it.removed(now) else it })

  fun reset(now: Long) =
    Judged(
      excluded.mapValues { (_, it) -> if (it.live) it.removed(now) else it },
      pins.mapValues { (_, it) -> if (it.live) Pin(now, now) else it },
    )
}

private val Exclusion.live
  get() = deletedAt == null

private val Pin.live
  get() = deletedAt == null

private fun Exclusion.removed(now: Long) = copy(updatedAt = now, deletedAt = now)

private fun Probe.fault(read: Int): Reason? =
  when {
    errored -> Reason.Error
    !matched -> Reason.NoMatch
    farBehind(read) -> Reason.Behind
    else -> null
  }
