package com.anipoex.ui.library

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import com.anipoex.shared.library.TitlePosition
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.check
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jetbrains.compose.resources.painterResource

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

  val asked = listOf(search, genre, options.started, options.completed, options.sort, options.ascending)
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
  val marked = { id: Int -> if (panes.fits && panes.x < panes.width) id == panes.manga else null }
  val open = { id: Int -> onChange(panes.opened(id)) }
  val header = @Composable { if (shown.genres.isNotEmpty()) GenreChips(shown.genres, genre) { genre = it } }
  val empty =
    @Composable {
      Nothing(search, genre, options.filtered, { model.options.set(options.unfiltered()) }) { genre = null }
    }
  if (asRows) MangaRows(shown.manga, marked, open, rows, header, empty)
  else {
    // Narrow cards have no room for a title of their own.
    val title = if (panes.fits && panes.libraryIsNarrow) TitlePosition.Over else options.title
    MangaGrid(shown.manga, options.columns(panes.x), title, marked, open, grid, header, empty)
  }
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
    Modifier.fillMaxWidth().padding(vertical = 48.dp),
  ) {
    if (filtered) TextButton(onClearFilters) { Text("Clear filters") }
    if (genre != null) TextButton(onShowAll) { Text("Show all") }
  }
}

@Composable
private fun GenreChips(genres: List<String>, chosen: String?, onChoose: (String?) -> Unit) {
  LazyRow(
    // Out to the pane's edges, past the grid's own padding.
    Modifier.layout { measurable, constraints ->
      val gutter = GUTTER.roundToPx()
      val width = constraints.maxWidth + gutter * 2
      val row = measurable.measure(constraints.copy(minWidth = width, maxWidth = width))
      layout(constraints.maxWidth, row.height) { row.place(-gutter, 0) }
    },
    contentPadding = PaddingValues(horizontal = GUTTER),
    horizontalArrangement = Arrangement.spacedBy(8.dp),
  ) {
    items(listOf(null) + genres) { genre ->
      FilterChip(
        selected = genre == chosen,
        onClick = { onChoose(genre) },
        label = { Text(genre ?: "All genres") },
        leadingIcon =
          if (genre != chosen) null
          else {
            { Icon(painterResource(Res.drawable.check), null, Modifier.size(FilterChipDefaults.IconSize)) }
          },
      )
    }
  }
}
