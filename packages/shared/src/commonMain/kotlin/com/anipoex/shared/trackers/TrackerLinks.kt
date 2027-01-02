package com.anipoex.shared.trackers

import com.anipoex.shared.Saved
import com.anipoex.shared.sync.SavedTable
import kotlinx.serialization.builtins.serializer

private const val OF_SITE = "/mangaupdates"

private val Int.key
  get() = "$this$OF_SITE"

/** The series the user linked to each manga, by `manga/site`: the Expo app's name and shape. */
internal class TrackerLinks(saved: Saved) : SavedTable<String>(saved, "tracker-links", String.serializer()) {
  operator fun get(manga: Int) = changes.value[manga.key]

  /** By manga, without those of other sites. */
  val all: Map<Int, String>
    get() =
      changes.value.entries
        .mapNotNull { (key, series) -> key.removeSuffix(OF_SITE).toIntOrNull()?.let { it to series } }
        .toMap()

  fun link(manga: Int, series: String) = put { it + (manga.key to series) }

  fun unlink(manga: Int) = put { it - manga.key }
}
