package com.anipoex.shared.migration

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

private const val VERSION = "1"

/** What the Expo app left for this one, by the name of each of its stores. */
sealed interface OldData {
  data object None : OldData

  /** There was data: tell the user, never start from scratch in silence. */
  data object Unreadable : OldData

  /** Internal: Swift crashes on reading a map that holds JSON objects. */
  class Found internal constructor(internal val tables: Map<String, JsonElement>) : OldData
}

/** [text] is `native-export.json` and [next] `native-export.next.json`; null when missing. */
fun readOldData(text: String?, next: String?): OldData {
  // The Expo app deletes the old file and then renames the new one over it.
  val copy = text ?: next ?: return OldData.None
  return try {
    val file = Json.parseToJsonElement(copy).jsonObject
    if (file.getValue("version").jsonPrimitive.content != VERSION) return OldData.Unreadable
    OldData.Found(file.getValue("tables").jsonObject)
  } catch (_: IllegalArgumentException) {
    OldData.Unreadable
  } catch (_: NoSuchElementException) {
    OldData.Unreadable
  }
}
