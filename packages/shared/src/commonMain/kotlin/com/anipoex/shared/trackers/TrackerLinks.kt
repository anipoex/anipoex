package com.anipoex.shared.trackers

import com.anipoex.shared.Saved
import com.anipoex.shared.sync.SavedTable
import kotlinx.serialization.builtins.serializer

private val Int.key
  get() = "$this/mangaupdates"

/** The series the user linked to each manga, by `manga/site`: the Expo app's name and shape. */
internal class TrackerLinks(saved: Saved) : SavedTable<String>(saved, "tracker-links", String.serializer()) {
  operator fun get(manga: Int) = changes.value[manga.key]

  fun link(manga: Int, series: String) = put { it + (manga.key to series) }

  fun unlink(manga: Int) = put { it - manga.key }
}
