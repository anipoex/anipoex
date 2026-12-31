package com.anipoex.shared.sync

import com.anipoex.shared.community.Confirm
import com.anipoex.shared.timeAgo
import kotlin.time.Clock
import kotlin.time.Instant
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow

const val SYNC_NOTE = "Settings, sources and scans sync across your devices."

/** Over [SyncState.moments]. */
const val SYNC_HELP = "When it syncs"

/** Before one is chosen. */
const val SYNC_FOLDER_NOTE = "iCloud Drive, OneDrive or any synced folder"

const val SYNC_MINUTES_NOTE = "How often an open app looks for changes"

/** Between looks for changes while the app is open; 0 is never. */
val syncMinutes = listOf(0, 1, 5, 15)

fun syncMinutesLabel(minutes: Int) = if (minutes == 0) "Off" else "$minutes min"

fun disconnecting() =
  Confirm(
    "Disconnect GitHub?",
    "This device stops syncing, and its files leave the gist once the other devices have its changes. " +
      "Its data stays here.",
    confirm = "Disconnect",
    cancel = "Cancel",
    destructive = true,
  )

fun stoppingFolder() =
  Confirm(
    "Stop syncing through this folder?",
    "This device stops reading and writing it, and its files leave once the other devices have its changes. " +
      "Its data stays here.",
    confirm = "Stop",
    cancel = "Cancel",
    destructive = true,
  )

fun forgetting(device: SyncedDevice) =
  Confirm(
    "Forget ${device.title}?",
    "Its files leave the sync once this device has its changes, so nothing is lost. " +
      "A device still in use comes back with its next sync.",
    confirm = "Forget",
    cancel = "Cancel",
    destructive = true,
  )

data class SyncAccount(val login: String, val avatarUrl: String?, val gistUrl: String?)

/** While the user types [code] at [address]; null until GitHub gives it. */
data class Connecting(val code: String? = null, val address: String? = null, val problem: String? = null)

/** One that syncs through the same gist or folder. */
data class SyncedDevice(
  val id: String,
  val title: String,
  /** Null from a version that didn't say. */
  val kind: DeviceKind?,
  val current: Boolean,
  internal val lastChange: Long = 0,
  internal val older: Boolean = false,
) {
  fun detail(): String? = detail(nowMs())

  internal fun detail(now: Long): String? =
    listOfNotNull(
      "On an older version".takeIf { older && !current },
      lastChange.takeIf { it > 0 }?.let { "Changed ${ago(it, now)}" },
    ).joinToString(" · ").ifEmpty { null }
}

/** The folder the user chose, by its own [name]. */
data class SyncFolder(
  val name: String,
  val busy: Boolean = false,
  val problem: String? = null,
  internal val lastSync: Long? = null,
) {
  fun status(): String = status(nowMs())

  internal fun status(now: Long) = status(busy, problem, "", lastSync, now)
}

/** Of the gist, but for its [folder], which works with or without one. */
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
  val folder: SyncFolder? = null,
  /** A computer notices by itself what another device leaves in the folder. */
  internal val watches: Boolean = false,
) {
  /** Through anything. */
  val connected
    get() = account != null || folder != null

  fun status(): String = status(nowMs())

  val moments: String
    get() {
      val all =
        listOfNotNull(
          "When the app opens or comes back",
          "A few seconds after a change",
          "When the connection comes back",
          "When a file in the folder changes".takeIf { watches && folder != null },
          "Every $minutes min while it's open".takeIf { minutes > 0 },
        )
      return all.joinToString("\n") { "• $it" } +
        "\n\nEach device writes its own files to the gist or folder, and for each item the newest change wins. " +
        "A change made offline goes out on the next sync."
    }

  internal fun status(now: Long) = status(busy, problem, waiting, lastSync, now)
}

private fun status(busy: Boolean, problem: String?, waiting: String, lastSync: Long?, now: Long): String =
  when {
    busy -> "Syncing…"
    problem != null -> problem
    waiting.isNotEmpty() -> "Waiting for connection · $waiting"
    lastSync != null -> "Synced ${ago(lastSync, now)}"
    else -> "Not synced yet"
  }

/**
 * What this user chose, the same on every device, through a gist of theirs, a
 * folder another app keeps in sync, or both. Call it from the main thread.
 */
interface Sync {
  val state: StateFlow<SyncState>

  /** To say once. */
  val said: Flow<String>

  /** Asks for a code to type on GitHub and waits until it is. */
  fun connect(): Job

  fun cancelConnect()

  /** What is here stays. */
  fun disconnect(): Job

  /** One the user picked, as this system saves it. What it had goes on in the last one, if any. */
  fun useFolder(location: String): Job

  /** What is here stays. */
  fun stopFolder(): Job

  /** After the one running, if any. */
  fun now(): Job

  fun every(minutes: Int)

  /** The app is in front again. */
  fun cameBack()

  /** It no longer is, and may be stopped soon: what waits goes now. */
  fun left(): Job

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
