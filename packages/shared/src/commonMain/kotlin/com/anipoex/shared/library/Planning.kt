package com.anipoex.shared.library

import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.TrackingForm
import kotlinx.coroutines.Job

private val planned = TrackingForm(status = ListStatus.Planning)

/**
 * Whether a [manga] of the catalog is in no list. Adding one that is would lose
 * its status, so it takes both AniList's word and the lists, once they load.
 */
fun Library.lacks(manga: MangaItem): Boolean =
  !manga.listed && state.value.lists.isNotEmpty() && tracking(manga.id) == null

fun Library.plan(manga: Int): Job? = save(manga, TrackingForm(), planned)

/** Undoes [plan], unless the user changed something since. */
fun Library.unplan(manga: Int): Job? = if (tracking(manga) == planned) remove(manga) else null
