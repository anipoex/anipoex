package com.anipoex.shared.sync

import com.anipoex.shared.timeAgo
import kotlin.time.Clock
import kotlin.time.Instant
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow

/** Minutes between looks at the gist while the app is open; 0 is never. */
val SYNC_MINUTES = listOf(0, 1, 5, 15)

data class SyncAccount(val login: String, val avatarUrl: String?, val gistUrl: String?)

/** While the user types [code] at [address]; null until GitHub gives it. */
data class Connecting(val code: String? = null, val address: String? = null, val problem: String? = null)

/** One that syncs with the same gist. */
data class SyncedDevice(
  val id: String,
  val title: String,
  /** Null from a version that didn't say. */
  val kind: DeviceKind?,
  val current: Boolean,
  internal val lastChange: Long,
  internal val older: Boolean,
) {
  fun detail(): String? = detail(nowMs())

  internal fun detail(now: Long): String? =
    listOfNotNull(
      "On an older version".takeIf { older && !current },
      lastChange.takeIf { it > 0 }?.let { "Changed ${ago(it, now)}" },
    ).joinToString(" · ").ifEmpty { null }
}

data class SyncState(
  /** Null while it isn't connected. */
  val account: SyncAccount? = null,
  val busy: Boolean = false,
  /** Why the last sync failed. No connection isn't a failure: the next one catches up. */
  val problem: String? = null,
  /** Only connecting again fixes it. */
  val revoked: Boolean = false,
  /** What changed here without a connection, as "2 pins · 1 setting". */
  val waiting: String = "",
  val minutes: Int = 5,
  /** This one first. */
  val devices: List<SyncedDevice> = emptyList(),
  val connecting: Connecting? = null,
  internal val lastSync: Long? = null,
) {
  fun status(): String = status(nowMs())

  internal fun status(now: Long): String =
    when {
      busy -> "Syncing…"
      problem != null -> problem
      waiting.isNotEmpty() -> "Waiting for connection · $waiting"
      lastSync != null -> "Synced ${ago(lastSync, now)}"
      else -> "Not synced yet"
    }
}

/** What this user chose, the same on every device, through a gist of theirs. Call it from the main thread. */
interface Sync {
  val state: StateFlow<SyncState>

  /** To say once. */
  val said: Flow<String>

  /** Asks for a code to type on GitHub and waits until it is. */
  fun connect(): Job

  fun cancelConnect()

  /** What is here stays. */
  fun disconnect(): Job

  /** After the one running, if any. */
  fun now(): Job

  fun every(minutes: Int)

  /** The app is in front again. */
  fun cameBack()

  /** It no longer is, and may be stopped soon: what waits goes now. */
  fun left(): Job?

  /** One still in use comes back with its next sync. */
  fun forget(device: SyncedDevice): Job
}

private fun nowMs() = Clock.System.now().toEpochMilliseconds()

private fun ago(at: Long, now: Long) = timeAgo(at / 1000, Instant.fromEpochMilliseconds(now)).spoken

/** Singular and plural, in this order. */
private val COUNTED =
  mapOf(
    "settings" to ("setting" to "settings"),
    "matches" to ("source pick" to "source picks"),
    "manual-matches" to ("manual match" to "manual matches"),
    "prequels" to ("prequel" to "prequels"),
    "chapter-offsets" to ("chapter offset" to "chapter offsets"),
    "exclusions" to ("exclusion" to "exclusions"),
    "pins" to ("pin" to "pins"),
    "probes" to ("source check" to "source checks"),
    "extensions" to ("extension" to "extensions"),
  )

/** "1 setting · 3 source picks", from how many of each table. */
internal fun counted(tables: Map<String, Int>): String =
  COUNTED.mapNotNull { (table, words) ->
    tables[table]?.takeIf { it > 0 }?.let { "$it ${if (it == 1) words.first else words.second}" }
  }.joinToString(" · ")
