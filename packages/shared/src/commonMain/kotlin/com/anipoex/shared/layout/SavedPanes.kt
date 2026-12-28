package com.anipoex.shared.layout

import com.anipoex.shared.Saved

private const val KEY = "device.panes"

/** Where the divider was left, the same after a restart. */
class SavedPanes(private val saved: Saved) {
  /** Null before the first choice. */
  fun read(): Panes? {
    val (shown, library) = saved.read(KEY)?.split(' ')?.takeIf { it.size == 2 } ?: return null
    return Panes(0, shown = Shown.entries.find { it.name == shown } ?: return null, library = library.toIntOrNull())
  }

  fun write(panes: Panes) {
    // The detail fills the window only while a manga is open, and none is at launch.
    val shown = if (panes.shown == Shown.Detail) Shown.Both else panes.shown
    saved.write(KEY, "$shown ${panes.library}")
  }
}
