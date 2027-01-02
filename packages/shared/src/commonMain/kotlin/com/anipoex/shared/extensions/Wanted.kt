package com.anipoex.shared.extensions

import com.anipoex.shared.Saved
import com.anipoex.shared.sync.SavedTable
import kotlinx.serialization.Serializable

// The Expo app's name and shape.
private const val KEY = "extension-installs"

/** One the user keeps on every device, from a repository with this key: two can list it, each with its own build. */
@Serializable internal data class Wanted(val name: String, val signingKey: String? = null)

/** By package. */
internal class WantedExtensions(saved: Saved) :
  SavedTable<Wanted>(saved, KEY, Wanted.serializer(), name = "extensions") {
  val all
    get() = changes.value

  fun add(build: InstalledExtension) {
    // Its name can differ here: that is no news for the others.
    if (all[build.pkg]?.signingKey != build.signingKey) {
      put { it + (build.pkg to Wanted(build.name, build.signingKey)) }
    }
  }

  fun remove(pkg: String) {
    if (pkg in all) put { it - pkg }
  }
}
