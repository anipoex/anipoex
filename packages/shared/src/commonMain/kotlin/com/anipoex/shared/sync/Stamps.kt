package com.anipoex.shared.sync

import com.anipoex.shared.sources.Files
import kotlin.time.Clock
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable

/** When a record changed, in ms. A removed [local] one was never published. */
@Serializable
internal data class Stamp(val updatedAt: Long, val deletedAt: Long? = null, val local: Boolean = false)

/** When each record last changed on this device, syncing or not: a store has no dates of its own. */
internal class Stamps(
  private val files: Files,
  private val tables: List<SyncTable<*>>,
  scope: CoroutineScope,
  private val clock: () -> Long = { Clock.System.now().toEpochMilliseconds() },
) {
  private class Known<T : Any>(var values: Map<String, T>, var stamps: Map<String, Stamp>, val readable: Boolean)

  private val known = mutableMapOf<String, Known<*>>()
  private val turn = Mutex()

  init {
    for (table in tables) scope.launch { table.changes.collect { turn.withLock { look(table) } } }
  }

  /** Dates what changed since the last look. */
  suspend fun catchUp() = turn.withLock { for (table in tables) look(table) }

  suspend fun of(table: String): Map<String, Stamp> = turn.withLock { known[table]?.stamps.orEmpty() }

  /**
   * Writes what [won] over what was [seen], with its own dates. What changed
   * meanwhile stays. Returns how many records are different now.
   */
  suspend fun <T : Any> apply(table: SyncTable<T>, seen: Map<String, T>, won: Records): Int =
    turn.withLock {
      val here = look(table)
      val changes = buildMap {
        for ((key, record) in won) {
          if (record.value == null) put(key, null) else table.decode(record.value)?.let { put(key, it) }
        }
      }
      val taken = table.write(seen, changes)
      here.values = here.values.changed(changes.filterKeys { it in taken })
      keep(table, here, taken.associateWith { won.getValue(it).run { Stamp(updatedAt, deletedAt) } })
      taken.count { seen[it] != changes[it] }
    }

  private suspend fun <T : Any> look(table: SyncTable<T>): Known<T> =
    withContext(Dispatchers.Default) {
      val now = table.read()
      @Suppress("UNCHECKED_CAST")
      val here = known[table.name] as Known<T>? ?: first(table, now).also { known[table.name] = it }
      val at = clock()
      val dated = buildMap {
        for ((key, value) in now) if (here.values[key] != value) put(key, Stamp(at))
        for ((key, value) in here.values) if (key !in now) put(key, Stamp(at, at, table.isLocal(value)))
      }
      here.values = now
      keep(table, here, dated)
      here
    }

  /** What was there with no date is older than any change. */
  private suspend fun <T : Any> first(table: SyncTable<T>, now: Map<String, T>): Known<T> {
    val stored = files.table<Stamp>(table.name)
    val since = clock() - KEPT_AFTER_REMOVAL.inWholeMilliseconds
    return Known(now, stored.orEmpty().filterValues { it.deletedAt == null || it.deletedAt > since }, stored != null)
  }

  private suspend fun keep(table: SyncTable<*>, here: Known<*>, new: Map<String, Stamp>) {
    if (new.isEmpty()) return
    here.stamps += new
    // Writing would lose all it has.
    if (here.readable) files.keepTable(table.name, here.stamps)
  }
}

/** Null removes. */
internal fun <T : Any> Map<String, T>.changed(changes: Map<String, T?>): Map<String, T> =
  toMutableMap().also { all -> for ((key, value) in changes) if (value == null) all -= key else all[key] = value }
