package com.anipoex.ui.library

import com.anipoex.shared.library.MangaList
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.bookmark
import com.anipoex.ui.resources.cancel
import com.anipoex.ui.resources.edit_note
import com.anipoex.ui.resources.menu_book
import com.anipoex.ui.resources.pause
import com.anipoex.ui.resources.replay
import com.anipoex.ui.resources.sports_score

/** A custom list has none of its own. */
internal val MangaList.icon
  get() = ListStatus.entries.find { it.key == key }?.icon ?: Res.drawable.edit_note

internal val ListStatus.icon
  get() =
    when (this) {
      ListStatus.Reading -> Res.drawable.menu_book
      ListStatus.Planning -> Res.drawable.bookmark
      ListStatus.Completed -> Res.drawable.sports_score
      ListStatus.Paused -> Res.drawable.pause
      ListStatus.Dropped -> Res.drawable.cancel
      ListStatus.Rereading -> Res.drawable.replay
    }
