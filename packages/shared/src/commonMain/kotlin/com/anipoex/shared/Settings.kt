package com.anipoex.shared

import com.anipoex.shared.sync.SyncTable
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

/** The Expo app's that sync, those with no page here yet too. */
private val SECTIONS = listOf("theme", "home", "mangaList", "extensions", "sources", "localCatalog")

/** What the user chose, by section, as the Expo app stores it. */
internal class Settings(private val saved: Saved) {
  private val changes = MutableStateFlow(0)
  private val readers = mutableListOf<() -> Unit>()

  fun section(name: String): JsonObject = saved.read(name).parsed()

  /** Over what is there: another app can keep more in the same section. */
  fun patch(name: String, fields: JsonObject) {
    val before = section(name)
    val after = JsonObject(before + fields)
    if (after != before) write(name, after)
  }

  /** [read] runs after another device's settings are in. */
  fun onPull(read: () -> Unit) {
    readers += read
  }

  private fun write(name: String, section: JsonObject) {
    saved.write(name, section.toString())
    changes.update { it + 1 }
  }

  val table =
    object : SyncTable<JsonObject> {
      override val name = "settings"
      override val changes = this@Settings.changes

      override suspend fun read() = SECTIONS.associateWith(::section).filterValues { it.isNotEmpty() }

      override suspend fun write(seen: Map<String, JsonObject>, changes: Map<String, JsonObject?>): Set<String> {
        val now = read()
        val taken = changes.filterKeys { it in SECTIONS && now[it] == seen[it] }
        for ((name, section) in taken) if (section != now[name]) write(name, section ?: JsonObject(emptyMap()))
        readers.forEach { it() }
        return taken.keys
      }

      override fun encode(value: JsonObject) = value

      override fun decode(json: JsonElement) = json as? JsonObject
    }
}

/** Empty for anything else. */
internal fun String?.parsed(): JsonObject =
  this?.let { runCatching { Json.parseToJsonElement(it) as? JsonObject }.getOrNull() } ?: JsonObject(emptyMap())
