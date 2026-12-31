package com.anipoex.shared.sync

import com.anipoex.shared.sources.Files
import kotlin.time.Clock
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable

/** When a record changed, in ms. A removed [local] one was never published. */
@Serializable
internal data class Stamp(val updatedAt: Long, val deletedAt: Long? = null, val local: Boolean = false)

/** A store as it is now, and when its records changed; what was there with no date is older than any change. */
internal class Dated<T : Any>(val values: Map<String, T>, val stamps: Map<String, Stamp>)

/** When each record last changed on this device, syncing or not: a store has no dates of its own. */
internal class Stamps(
  private val files: Files,
  private val tables: List<SyncTable<*>>,
  scope: CoroutineScope,
  private val clock: () -> Long = { Clock.System.now().toEpochMilliseconds() },
) {
  private class Known<T : Any>(var values: Map<String, T>, var stamps: Map<String, Stamp>, val readable: Boolean)

  private val mutableChanges = MutableStateFlow(0)

  /** How many times this device changed something. */
  val changes: StateFlow<Int> = mutableChanges
  val worker = files.worker
  private val known = mutableMapOf<String, Known<*>>()
  private val turn = Mutex()

  init {
    for (table in tables) scope.launch { table.changes.collect { turn.withLock { look(table) } } }
  }

  suspend fun <T : Any> now(table: SyncTable<T>): Dated<T> =
    turn.withLock { look(table).run { Dated(values, stamps) } }

  /** Dates every change until now, and returns how many times there were some. */
  suspend fun catchUp(): Int {
    for (table in tables) now(table)
    return changes.value
  }

  /** How many records of each table changed after [time], but for those that stay here. */
  suspend fun changedSince(time: Long): Map<String, Int> = tables.associate { it.name to it.changedSince(time) }

  private suspend fun <T : Any> SyncTable<T>.changedSince(time: Long): Int {
    val here = now(this)
    return here.stamps.count { (key, stamp) ->
      stamp.updatedAt > time && !stamp.local && here.values[key]?.let(::isLocal) != true
    }
  }

  /**
   * Writes what [won] over what was [seen], with its own dates. What changed
   * meanwhile stays. Returns how many records are different now.
   */
  suspend fun <T : Any> apply(table: SyncTable<T>, seen: Map<String, T>, won: Records): Int =
    turn.withLock {
      val here = look(table)
      val changes =
        withContext(files.worker) {
          buildMap {
            for ((key, record) in won) {
              if (record.value == null) put(key, null) else table.decode(record.value)?.let { put(key, it) }
            }
          }
        }
      val taken = table.write(seen, changes)
      here.values = here.values.changed(changes.filterKeys { it in taken })
      keep(table, here, taken.associateWith { won.getValue(it).run { Stamp(updatedAt, deletedAt) } })
      taken.count { seen[it] != changes[it] }
    }

  private suspend fun <T : Any> look(table: SyncTable<T>): Known<T> =
    withContext(files.worker) {
      val now = table.read()
      @Suppress("UNCHECKED_CAST")
      val here = known[table.name] as Known<T>? ?: first(table, now).also { known[table.name] = it }
      val time = clock()
      // Newer than what it replaces, even from a device whose clock runs ahead.
      fun at(key: String) = here.stamps[key]?.let { maxOf(time, it.updatedAt + 1, (it.deletedAt ?: 0) + 1) } ?: time
      val dated = buildMap {
        for ((key, value) in now) if (here.values[key] != value) put(key, Stamp(at(key)))
        for ((key, value) in here.values) {
          if (key !in now) at(key).let { put(key, Stamp(it, it, table.isLocal(value))) }
        }
      }
      here.values = now
      if (dated.isNotEmpty()) mutableChanges.update { it + 1 }
      keep(table, here, dated)
      here
    }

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
