package com.anipoex.shared

import com.anipoex.shared.sync.SyncTable
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.contentOrNull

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
    if (after != before) write(name, after.toString())
  }

  /** [read] runs after another device's settings are in. */
  fun onPull(read: () -> Unit) {
    readers += read
  }

  private fun write(name: String, text: String) {
    saved.write(name, text)
    changes.update { it + 1 }
  }

  val table =
    object : SyncTable<JsonObject> {
      override val name = "settings"
      override val changes = this@Settings.changes

      /** An empty one is there too: without it, taking it from another device would look like a removal. */
      override suspend fun read() = buildMap {
        for (name in SECTIONS) saved.read(name).parsedOrNull()?.let { put(name, it) }
      }

      override suspend fun write(seen: Map<String, JsonObject>, changes: Map<String, JsonObject?>): Set<String> {
        val now = read()
        val taken = changes.filterKeys { it in SECTIONS && now[it] == seen[it] }
        for ((name, section) in taken) if (section != now[name]) write(name, section?.toString().orEmpty())
        readers.forEach { it() }
        return taken.keys
      }

      override fun encode(value: JsonObject) = value

      override fun decode(json: JsonElement) = json as? JsonObject

      override fun join(newer: JsonObject, older: JsonObject): JsonObject {
        val repos = newer["repos"] as? JsonArray ?: return JsonObject(older + newer)
        val known = repos.map { it.address() }
        val more = (older["repos"] as? JsonArray).orEmpty().filter { it.address() !in known }
        return JsonObject(older + newer + ("repos" to JsonArray(repos + more)))
      }
    }
}

/** Of a repository, also one saved before it had its own. */
private fun JsonElement.address(): String? {
  val repo = this as? JsonObject
  fun text(key: String) = (repo?.get(key) as? JsonPrimitive)?.contentOrNull
  return text("indexUrl") ?: text("baseUrl")?.let { "$it/repo.json" }
}

/** Empty for anything else. */
internal fun String?.parsed(): JsonObject = parsedOrNull() ?: JsonObject(emptyMap())

private fun String?.parsedOrNull(): JsonObject? =
  this?.let { runCatching { Json.parseToJsonElement(it) as? JsonObject }.getOrNull() }
