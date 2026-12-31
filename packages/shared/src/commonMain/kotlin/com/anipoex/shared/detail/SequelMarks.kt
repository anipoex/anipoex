package com.anipoex.shared.detail

import com.anipoex.shared.Saved
import com.anipoex.shared.sync.SyncTable
import com.anipoex.shared.sync.changed
import kotlin.time.Clock
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.updateAndGet
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.longOrNull

private const val KEY = "sequel-marks"
private const val HIDDEN = "hiddenAt"
private const val TOLD = "noticedAt"

/** When the user hid each sequel, and when a notice told of it, by `manga/hiddenAt` as it syncs. */
internal class SequelMarks(private val saved: Saved) : SyncTable<Long> {
  override val name = KEY
  override val changes = MutableStateFlow(stored())

  fun isHidden(sequel: Int) = "$sequel/$HIDDEN" in changes.value

  /** On any device. */
  fun wasTold(sequel: Int) = "$sequel/$TOLD" in changes.value

  fun hide(sequel: Int) = mark(sequel, HIDDEN)

  fun told(sequel: Int) = mark(sequel, TOLD)

  private fun mark(sequel: Int, what: String) =
    put { it + ("$sequel/$what" to Clock.System.now().toEpochMilliseconds()) }

  fun show(sequels: List<Int>) = put { it - sequels.map { id -> "$id/$HIDDEN" }.toSet() }

  private fun put(change: (Map<String, Long>) -> Map<String, Long>) =
    saved.write(KEY, Json.encodeToString(changes.updateAndGet(change)))

  private fun stored(): Map<String, Long> =
    try {
      saved.read(KEY)?.let { Json.decodeFromString<Map<String, Long>>(it) }.orEmpty()
    } catch (_: IllegalArgumentException) {
      emptyMap()
    }

  override suspend fun read() = changes.value

  override suspend fun write(seen: Map<String, Long>, changes: Map<String, Long?>): Set<String> {
    var taken = emptyMap<String, Long?>()
    put { now ->
      taken = changes.filterKeys { now[it] == seen[it] }
      now.changed(taken)
    }
    return taken.keys
  }

  override fun encode(value: Long) = JsonPrimitive(value)

  override fun decode(json: JsonElement) = (json as? JsonPrimitive)?.longOrNull
}
