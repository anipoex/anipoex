package com.anipoex.shared.sync

import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable

/** This device, as the others name it. The [id] is only of a-z and 0-9, for its files' names. */
internal class ThisDevice(val id: String, val name: String, val kind: DeviceKind)

/** One with files on the target; its [format] is the oldest of them. */
@Serializable
internal data class SyncDevice(
  val id: String,
  val name: String? = null,
  val kind: DeviceKind? = null,
  val lastChange: Long = 0,
  val format: Int = SYNC_FORMAT,
)

internal class Outcome(val pulled: Int, val devices: List<SyncDevice>)

/** Merges every device's files with the stores here, record by record. */
internal class SyncTables(
  private val tables: List<SyncTable<*>>,
  private val stamps: Stamps,
  private val me: ThisDevice,
  private val clock: () -> Long,
) {
  /**
   * The [first] one joins what a table can, unless this device's file is there:
   * what that has and this device doesn't was removed. Then it calls [joined].
   */
  suspend fun sync(target: SyncTarget, first: Boolean = false, joined: () -> Unit = {}): Outcome {
    val known = tables.map { it.name }
    // All before any merge, so that one that can't be read leaves nothing half done.
    val read = target.list().filter { isSyncFile(it) && tableOf(it) in known }.associateWith { target.read(it) }
    val devices = mutableMapOf<String, SyncDevice>()
    val out = mutableMapOf<String, String>()
    var pulled = 0
    for (table in tables) {
      val own = syncFileName(table.name, me.id)
      val texts = read.filterKeys { tableOf(it) == table.name }
      val files = withContext(stamps.worker) { texts.values.mapNotNull { it?.let { readSyncFile(it, table.name) } } }
      val (changed, mine) = merge(table, files, first && files.none { it.device == me.id })
      for (file in files.filter { it.device != me.id } + mine) devices[file.device] = file.seen(devices[file.device])
      val text = withContext(stamps.worker) { mine.text() }
      pulled += changed
      if (text != texts[own]) out[own] = text
    }
    if (first) joined()
    target.write(out)
    return Outcome(pulled, devices.values.toList())
  }

  private fun SyncFile.seen(before: SyncDevice?) =
    SyncDevice(
      device, name, kind,
      maxOf(before?.lastChange ?: 0, records.values.maxOfOrNull { it.at } ?: 0),
      minOf(before?.format ?: format, format),
    )

  /** How many records changed here, and this device's file. */
  private suspend fun <T : Any> merge(table: SyncTable<T>, files: List<SyncFile>, first: Boolean): Pair<Int, SyncFile> {
    fun isLocal(record: SyncRecord) = record.value?.let(table::decode)?.let(table::isLocal) == true
    val here = stamps.now(table)
    lateinit var mine: Records
    lateinit var shared: Records
    val all =
      withContext(stamps.worker) {
        // Older versions published what was only theirs.
        val copies = files.map { file -> file.records.filterValues { !isLocal(it) } }
        shared = merged(copies)
        mine = here.records(table, shared)
        if (table.localYields) {
          val elsewhere = copies.flatMap { copy -> copy.filterValues { it.value != null }.keys }.toSet()
          mine = mine.filter { (key, record) -> key !in elsewhere || !isLocal(record) }
        }
        merged(listOf(mine, shared)) + if (first) joined(table, mine, shared) else emptyMap()
      }
    val changed = stamps.apply(table, here.values, all.filter { (key, record) -> record !== mine[key] })
    return withContext(stamps.worker) {
      // Where one kept here won, the newest shared one, so a removal it outlived stays published.
      val published = buildMap {
        for ((key, record) in all) {
          val local = record === mine[key] && (here.stamps[key]?.local == true || isLocal(record))
          (if (local) shared[key] else record)?.let { put(key, it) }
        }
      }
      changed to SyncFile(me.id, me.name, me.kind, table.name, published.purged(clock()))
    }
  }

  /** Newer than both, to reach the devices that have either. */
  private fun <T : Any> joined(table: SyncTable<T>, mine: Records, shared: Records): Records = buildMap {
    for ((key, own) in mine) {
      val other = shared[key] ?: continue
      val (newer, older) = if (beats(own, other)) own to other else other to own
      val value = newer.value?.let(table::decode) ?: continue
      val all = table.join(value, older.value?.let(table::decode) ?: continue)
      if (all != value) put(key, SyncRecord(table.encode(all), maxOf(clock(), newer.at + 1)))
    }
  }

  /** One the same as in [shared] is that one, which can say more than this version reads. */
  private fun <T : Any> Dated<T>.records(table: SyncTable<T>, shared: Records): Records {
    val live = values.mapValues { (key, value) ->
      val at = stamps[key]?.updatedAt ?: 0
      shared[key]?.takeIf { it.updatedAt == at && it.value?.let(table::decode) == value }
        ?: SyncRecord(table.encode(value), at)
    }
    val removed = stamps.filter { (key, stamp) -> stamp.deletedAt != null && key !in values }
    return live + removed.mapValues { (_, stamp) -> SyncRecord(null, stamp.updatedAt, stamp.deletedAt) }
  }

  /**
   * Takes the files of [device] off when nothing is lost: another device has
   * each of its records, as new or newer. Those of tables this version lacks too.
   */
  suspend fun retire(device: String, target: SyncTarget): Boolean {
    val (own, rest) = target.list().filter(::isSyncFile).partition { it.endsWith(".$device.json") }
    val old = clock() - KEPT_AFTER_REMOVAL.inWholeMilliseconds
    if (rest.isNotEmpty()) {
      for (name in own) {
        val table = tableOf(name)
        val text = target.read(name) ?: continue
        val records = readSyncFile(text, table)?.records ?: return false
        val others = merged(rest.filter { tableOf(it) == table }.mapNotNull { other ->
          target.read(other)?.let { readSyncFile(it, table)?.records }
        })
        val carried = records.all { (key, record) ->
          record.deletedAt?.let { it <= old } == true || others[key]?.let { !beats(record, it) } == true
        }
        if (!carried) return false
      }
    }
    target.remove(own)
    return true
  }
}

private fun tableOf(file: String) = file.removePrefix("anipoex-").substringBefore('.')
