package com.anipoex.shared.sync

import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put

/** Raised when an older version couldn't read what this one writes. */
internal const val SYNC_FORMAT = 2

/** For its icon on the other devices. */
enum class DeviceKind {
  Phone,
  Tablet,
  Computer,
  Browser;

  internal val key = name.lowercase()
}

/** What one device has of one store, in the Expo app's format. */
internal class SyncFile(
  val device: String,
  /** As people call the device. */
  val name: String?,
  val kind: DeviceKind?,
  val table: String,
  val records: Records,
  val format: Int = SYNC_FORMAT,
) {
  /** On several lines, so the gist's history shows what changed. */
  fun text(): String {
    val file = buildJsonObject {
      put("format", format)
      put("device", device)
      name?.let { put("name", it) }
      kind?.let { put("kind", it.key) }
      put("table", table)
      put("records", JsonObject(records.keys.sorted().associateWith { records.getValue(it).toJson() }))
    }
    return pretty.encodeToString(file) + "\n"
  }
}

@OptIn(ExperimentalSerializationApi::class)
private val pretty = Json {
  prettyPrint = true
  prettyPrintIndent = "  "
}

private val NAME = Regex("""anipoex-[a-z-]+\.[a-z0-9]+\.json""")

/** Flat, as a gist has no folders. */
internal fun syncFileName(table: String, device: String) = "anipoex-$table.$device.json"

/** Exact on purpose: the copy a cloud makes of two that clash is out of date. */
internal fun isSyncFile(name: String) = NAME.matches(name)

/** Null for a newer format, another table or a broken file. */
internal fun readSyncFile(text: String, table: String): SyncFile? {
  val file =
    try {
      Json.parseToJsonElement(text) as? JsonObject
    } catch (_: IllegalArgumentException) {
      null
    } ?: return null
  val format = file["format"].number()?.toInt()?.takeIf { it in 1..SYNC_FORMAT } ?: return null
  val device = file["device"].text() ?: return null
  if (file["table"].text() != table) return null
  val records = file["records"] as? JsonObject ?: return null
  val kind = file["kind"].text()
  return SyncFile(
    device,
    file["name"].text(),
    DeviceKind.entries.find { it.key == kind },
    table,
    buildMap { for ((key, value) in records) record(value)?.let { put(key, it) } },
    format,
  )
}

private fun record(json: JsonElement): SyncRecord? {
  val record = json as? JsonObject ?: return null
  val updatedAt = record["updatedAt"].number() ?: return null
  if ("deletedAt" in record) return record["deletedAt"].number()?.let { SyncRecord(null, updatedAt, it) }
  // Taken as it is, one without its value would remove what others have.
  return record["value"]?.let { SyncRecord(it, updatedAt) }
}

private fun JsonElement?.text() = (this as? JsonPrimitive)?.takeIf { it.isString }?.content

private fun JsonElement?.number() = (this as? JsonPrimitive)?.takeIf { !it.isString }?.longOrNull
