package com.anipoex.ui.library

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.unit.dp
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.library.ListOptions
import com.anipoex.shared.library.MangaItem
import com.anipoex.ui.shell.Message
import com.anipoex.ui.shell.PickChip
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** One list as [asked]. */
internal class MangaPage(val asked: List<Any?>, val genres: List<String>, val manga: List<MangaItem>)

@Composable
internal fun MangaListPage(
  model: LibraryModel,
  list: String,
  revision: Int,
  search: String,
  options: ListOptions,
  panes: Panes,
  onChange: (Panes) -> Unit,
) {
  var genre by rememberSaveable { mutableStateOf<String?>(null) }
  var page by remember { mutableStateOf(model.pages[list]) }
  val grid = rememberLazyGridState()
  val rows = rememberLazyListState()
  val asRows = panes.fits && panes.libraryIsNarrow && options.narrowAsRows

  val asked = options.run { listOf(search, genre, unread, started, completed, sort, ascending) }
  LaunchedEffect(asked, revision) {
    val next =
      withContext(Dispatchers.Default) {
        val genres = model.library.genres(list)
        // A refresh can take the last manga of the chosen genre with it.
        val known = genre?.takeIf { it in genres }
        MangaPage(asked, genres, model.library.browse(list, search, known, options))
      }
    if (genre !in next.genres) genre = null
    // Another question starts at the top; the same one again stays in place.
    if (page.let { it != null && it.asked != asked }) {
      grid.requestScrollToItem(0)
      rows.requestScrollToItem(0)
    }
    page = next
    model.pages[list] = next
  }

  // Both hold the same items, so one can go on where the other was.
  val before = remember { booleanArrayOf(asRows) }
  SideEffect {
    if (before[0] != asRows) {
      if (asRows) rows.requestScrollToItem(grid.firstVisibleItemIndex)
      else grid.requestScrollToItem(rows.firstVisibleItemIndex)
      before[0] = asRows
    }
  }

  // An empty list would lose the restored position.
  val shown = page ?: return
  // While selecting, the mark says what is picked.
  val beside = panes.fits && panes.x < panes.width && !model.selection.active
  val marked = { id: Int -> if (beside) id == panes.manga else null }
  val ids = remember(shown) { shown.manga.map { it.id } }
  val actions =
    CardActions(model.selection, ids, model.scan, { model.selection = it }, downloads = model.downloads) {
      onChange(panes.opened(it))
    }
  val chips = rememberLazyListState()
  val header = @Composable { if (shown.genres.isNotEmpty()) GenreChips(shown.genres, genre, chips) { genre = it } }
  if (shown.manga.isEmpty())
    Column(Modifier.padding(GUTTER, 8.dp)) {
      header()
      Nothing(search, genre, options.filtered, { model.options.set(options.unfiltered()) }) { genre = null }
    }
  else if (asRows) MangaRows(shown.manga, panes.x, marked, actions, rows, header)
  else MangaGrid(shown.manga, panes.x, options.columns(panes.x), options.title, marked, actions, grid, header = header)
}

@Composable
private fun Nothing(
  search: String,
  genre: String?,
  filtered: Boolean,
  onClearFilters: () -> Unit,
  onShowAll: () -> Unit,
) {
  val words = search.trim()
  Message(
    "Nothing here",
    when {
      words.isNotEmpty() -> "We couldn't find any manga for “$words”."
      filtered -> "No manga match these filters."
      genre != null -> "No manga in “$genre” yet."
      else -> "This list is empty."
    },
    *listOfNotNull(
        ("Clear filters" to onClearFilters).takeIf { filtered },
        ("Show all" to onShowAll).takeIf { genre != null },
      )
      .toTypedArray(),
  )
}

@Composable
internal fun GenreChips(genres: List<String>, chosen: String?, state: LazyListState, onChoose: (String?) -> Unit) {
  ChipRow(state) {
    items(listOf(null) + genres) { genre ->
      PickChip(genre ?: "All genres", genre == chosen) { onChoose(genre) }
    }
  }
}

/** Out to the pane's edges, past the grid's own padding. */
@Composable
internal fun ChipRow(state: LazyListState = rememberLazyListState(), chips: LazyListScope.() -> Unit) {
  LazyRow(
    Modifier.layout { measurable, constraints ->
      val gutter = GUTTER.roundToPx()
      val width = constraints.maxWidth + gutter * 2
      val row = measurable.measure(constraints.copy(minWidth = width, maxWidth = width))
      layout(constraints.maxWidth, row.height) { row.place(-gutter, 0) }
    },
    state,
    contentPadding = PaddingValues(horizontal = GUTTER),
    horizontalArrangement = Arrangement.spacedBy(8.dp),
    content = chips,
  )
}
