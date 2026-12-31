package com.anipoex.shared.extensions

import com.anipoex.shared.Saved
import com.anipoex.shared.sync.SyncTable
import com.anipoex.shared.sync.changed
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement

// The Expo app's name and shape.
private const val KEY = "extension-installs"

private val lenient = Json { ignoreUnknownKeys = true }

/** One the user keeps on every device, from a repository with this key: two can list it, each with its own build. */
@Serializable internal data class Wanted(val name: String, val signingKey: String? = null)

/** By package. */
internal class WantedExtensions(private val saved: Saved) : SyncTable<Wanted> {
  override val name = "extensions"
  override val changes = MutableStateFlow(stored())

  val all
    get() = changes.value

  fun add(build: InstalledExtension) {
    // Its name can differ here: that is no news for the others.
    if (all[build.pkg]?.signingKey != build.signingKey) {
      keep(all + (build.pkg to Wanted(build.name, build.signingKey)))
    }
  }

  fun remove(pkg: String) {
    if (pkg in all) keep(all - pkg)
  }

  private fun keep(wanted: Map<String, Wanted>) {
    changes.value = wanted
    saved.write(KEY, lenient.encodeToString(wanted))
  }

  private fun stored(): Map<String, Wanted> =
    try {
      saved.read(KEY)?.let { lenient.decodeFromString<Map<String, Wanted>>(it) }.orEmpty()
    } catch (_: IllegalArgumentException) {
      emptyMap()
    }

  override suspend fun read() = all

  override suspend fun write(seen: Map<String, Wanted>, changes: Map<String, Wanted?>): Set<String> {
    val taken = changes.filterKeys { all[it] == seen[it] }
    all.changed(taken).let { if (it != all) keep(it) }
    return taken.keys
  }

  override fun encode(value: Wanted) = lenient.encodeToJsonElement(value)

  override fun decode(json: JsonElement): Wanted? =
    try {
      lenient.decodeFromJsonElement<Wanted>(json)
    } catch (_: IllegalArgumentException) {
      null
    }
}
