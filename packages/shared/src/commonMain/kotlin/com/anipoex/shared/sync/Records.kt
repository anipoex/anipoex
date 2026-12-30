package com.anipoex.shared.sync

import kotlin.time.Duration
import kotlin.time.Duration.Companion.days
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.put

/** By then every device has seen a removal. */
internal val KEPT_AFTER_REMOVAL = 90.days

/** One item of a store and when it changed, in ms; a removed one has no [value]. */
internal data class SyncRecord(val value: JsonElement?, val updatedAt: Long, val deletedAt: Long? = null) {
  /** Its last change, a removal too. */
  val at
    get() = maxOf(updatedAt, deletedAt ?: 0)

  fun toJson() = buildJsonObject {
    value?.let { put("value", it) }
    put("updatedAt", updatedAt)
    deletedAt?.let { put("deletedAt", it) }
  }

  fun canonical() = canonical(toJson())
}

/** By key: the way to the record in its store, such as `21/source-1`. */
internal typealias Records = Map<String, SyncRecord>

/** The same text for the same value on every device, the Expo app's too. */
internal fun canonical(value: JsonElement): String =
  when (value) {
    is JsonObject ->
      value.entries.sortedBy { it.key }.joinToString(",", "{", "}") { "${JsonPrimitive(it.key)}:${canonical(it.value)}" }
    is JsonArray -> value.joinToString(",", "[", "]", transform = ::canonical)
    // JavaScript has no 12.0.
    is JsonPrimitive -> if (value.isString) "$value" else value.content.removeSuffix(".0")
  }

/** The newer one, or else a value over a removal. A tie never goes by whose it is: two devices would swap forever. */
internal fun beats(a: SyncRecord, b: SyncRecord): Boolean =
  when {
    a.at != b.at -> a.at > b.at
    (a.deletedAt == null) != (b.deletedAt == null) -> a.deletedAt == null
    else -> a.canonical() > b.canonical()
  }

internal fun merged(copies: List<Records>): Records = buildMap {
  for (copy in copies) for ((key, record) in copy) {
    val best = get(key)
    if (best == null || beats(record, best)) put(key, record)
  }
}

internal fun Records.purged(now: Long, after: Duration = KEPT_AFTER_REMOVAL): Records =
  filterValues { it.deletedAt == null || it.deletedAt > now - after.inWholeMilliseconds }
