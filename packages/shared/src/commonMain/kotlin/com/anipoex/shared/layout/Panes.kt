package com.anipoex.shared.layout

import kotlin.math.abs

const val LIBRARY_MIN = 280
const val DETAIL_MIN = 290
private const val INSPECTOR = 330
private const val LIST = 360

enum class Shown { Library, Both, Detail }

enum class PanePreset { Grid, Inspector, TwoPanes, Detail }

/** The height keeps a phone on its side in one column. */
fun isCompact(windowWidth: Int, windowHeight: Int): Boolean = windowWidth < 600 || windowHeight < 480

/**
 * The library and the open manga side by side, in dp or points. [x] is where
 * the divider goes; a window with no room for both shows only one.
 */
data class Panes(
  /** What the navigation leaves of the window. */
  val width: Int,
  val compact: Boolean = false,
  val manga: Int? = null,
  val shown: Shown = Shown.Both,
  /** The library's chosen width; null keeps the detail as an inspector. */
  val library: Int? = null,
) {
  /** Room for both panes, so for a divider. */
  val fits: Boolean = !compact && width >= LIBRARY_MIN + DETAIL_MIN

  val x: Int =
    when {
      shown == Shown.Library -> width
      fits && shown == Shown.Both -> fitted(library ?: (width - INSPECTOR))
      manga == null -> width
      else -> 0
    }

  val preset: PanePreset? =
    when {
      x == width -> PanePreset.Grid
      x == 0 -> PanePreset.Detail
      library == null -> PanePreset.Inspector
      library == LIST -> PanePreset.TwoPanes
      else -> null
    }

  /** The open manga hides the library; false until there is a width. */
  val covered: Boolean = x == 0 && width > 0

  val libraryIsNarrow: Boolean = x < 400
  val detailIsWide: Boolean = width - x >= 560

  fun resized(width: Int, compact: Boolean = false): Panes = copy(width = width, compact = compact)

  fun opened(manga: Int): Panes =
    copy(manga = manga, shown = if (shown == Shown.Library) Shown.Both else shown)

  fun back(): Panes =
    if (fits) copy(shown = Shown.Both) else copy(manga = null, shown = Shown.Both)

  /** With no manga open, as when its account goes. */
  fun closed(): Panes = copy(manga = null, shown = if (shown == Shown.Detail) Shown.Both else shown)

  fun preset(preset: PanePreset): Panes =
    when (preset) {
      PanePreset.Grid -> copy(shown = Shown.Library)
      PanePreset.Inspector -> copy(shown = Shown.Both, library = null)
      PanePreset.TwoPanes -> copy(shown = Shown.Both, library = LIST)
      PanePreset.Detail -> copy(shown = Shown.Detail)
    }

  /** Both panes again, at the closest of the menu's two divisions. */
  fun nearest(): Panes = listOf(PanePreset.Inspector, PanePreset.TwoPanes).map(::preset).minBy { abs(it.x - x) }

  /** While dragging: past a pane's minimum it sticks, and further on it closes. */
  fun moved(to: Int): Panes =
    when {
      to < 190 && manga != null -> copy(shown = Shown.Detail)
      width - to < 150 -> copy(shown = Shown.Library)
      else -> copy(shown = Shown.Both, library = fitted(to))
    }

  /** A keyboard step; one that would stick goes on to the next position. */
  fun stepped(by: Int): Panes {
    val next = moved(x + by)
    return when {
      next.x != x -> next
      by < 0 -> moved(if (x == width) width - DETAIL_MIN else 0)
      else -> moved(if (x == 0) LIBRARY_MIN else width)
    }
  }

  private fun fitted(x: Int) = x.coerceIn(LIBRARY_MIN, maxOf(LIBRARY_MIN, width - DETAIL_MIN))
}
