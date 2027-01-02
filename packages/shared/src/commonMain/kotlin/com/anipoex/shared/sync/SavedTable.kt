package com.anipoex.shared.sync

import com.anipoex.shared.Saved
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.updateAndGet
import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement

// An old record can have an empty field, and a newer app's one more.
private val lenient = Json { ignoreUnknownKeys = true; coerceInputValues = true }

/** A small store that syncs, whole in memory and under one [key] of this device. */
internal abstract class SavedTable<T : Any>(
  private val saved: Saved,
  private val key: String,
  private val serializer: KSerializer<T>,
  final override val name: String = key,
) : SyncTable<T> {
  final override val changes = MutableStateFlow(stored())

  protected fun put(change: (Map<String, T>) -> Map<String, T>) =
    saved.write(key, lenient.encodeToString(changes.updateAndGet(change).mapValues { encode(it.value) }))

  private fun stored(): Map<String, T> =
    try {
      val all = saved.read(key)?.let { lenient.decodeFromString<Map<String, JsonElement>>(it) }.orEmpty()
      all.mapNotNull { (key, value) -> decode(value)?.let { key to it } }.toMap()
    } catch (_: IllegalArgumentException) {
      emptyMap()
    }

  final override suspend fun read() = changes.value

  final override suspend fun write(seen: Map<String, T>, changes: Map<String, T?>): Set<String> {
    var taken = emptyMap<String, T?>()
    put { now ->
      taken = changes.filterKeys { now[it] == seen[it] }
      now.changed(taken)
    }
    return taken.keys
  }

  final override fun encode(value: T) = lenient.encodeToJsonElement(serializer, value)

  final override fun decode(json: JsonElement): T? =
    try {
      lenient.decodeFromJsonElement(serializer, json)
    } catch (_: IllegalArgumentException) {
      null
    }
}
