package com.anipoex.shared.library

import com.anipoex.shared.community.Confirm
import com.anipoex.shared.tracking.ListStatus

/** The manga picked in one list, by id. */
data class Selection(
  val active: Boolean = false,
  /** Those a filter hides stay picked. */
  val picked: Set<Int> = emptySet(),
  /** Where a range starts. */
  val last: Int? = null,
) {
  fun started(manga: Int?) = Selection(true, setOfNotNull(manga), manga)

  fun toggled(manga: Int) = copy(picked = if (manga in picked) picked - manga else picked + manga, last = manga)

  /** From the last one picked to [manga], as a Shift-click does. */
  fun through(shown: List<Int>, manga: Int): Selection {
    val ends = listOf(shown.indexOf(last), shown.indexOf(manga))
    val range = if (-1 in ends) setOf(manga) else shown.subList(ends.min(), ends.max() + 1).toSet()
    return Selection(true, picked + range, manga)
  }

  fun all(shown: List<Int>) = copy(picked = picked + shown)

  fun inverted(shown: List<Int>) = copy(picked = picked - shown.toSet() + (shown - picked))

  /** Drops what left the list, and ends when that was all of it. */
  fun kept(listed: Set<Int>): Selection {
    val left = picked intersect listed
    return if (left.size == picked.size) this else if (left.isEmpty()) Selection() else copy(picked = left)
  }
}

enum class Held { All, Some, None }

/** How many of the picked manga a custom list holds. */
data class PickedList(val name: String, val held: Held)

/** What the picked manga share; [status] is null when they differ. */
data class Picked(val count: Int, val status: ListStatus?, val lists: List<PickedList>)

/** Asked before removing [count] manga at once. */
/** [note] is what else goes, if anything. */
fun leavingLibrary(count: Int, note: String? = null) =
  Confirm(
    "Remove $count manga from your list?",
    listOfNotNull("Their progress, score and dates on AniList go too.", note).joinToString(" "),
    confirm = "Remove",
    cancel = "Cancel",
    destructive = true,
  )
