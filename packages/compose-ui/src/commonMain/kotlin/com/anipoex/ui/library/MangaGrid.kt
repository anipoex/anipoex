package com.anipoex.ui.library

import androidx.compose.foundation.focusGroup
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.library.TitlePosition

internal val GUTTER = 16.dp

/** [header] and [empty] keep their place in the list: the first scrolls with it. */
@Composable
internal fun MangaGrid(
  manga: List<MangaItem>,
  columns: Int,
  title: TitlePosition,
  marked: (Int) -> Boolean?,
  onOpen: (Int) -> Unit,
  state: LazyGridState,
  header: @Composable () -> Unit,
  empty: @Composable () -> Unit,
) {
  var focused by remember { mutableIntStateOf(0) }
  // The focus only finds composed cards: a row still out of view comes in first.
  val reveal = { to: FocusDirection ->
    val step = if (to == FocusDirection.Down) 1 else if (to == FocusDirection.Up) -1 else 0
    val next = focused + step * columns
    val shown = state.layoutInfo.visibleItemsInfo.filter { it.contentType == "manga" }
    if (next in manga.indices && shown.none { it.key == manga[next].id }) {
      state.dispatchRawDelta(step * (shown.maxOfOrNull { it.size.height } ?: 0).toFloat())
    }
  }
  LazyVerticalGrid(
    GridCells.Fixed(columns),
    Modifier.fillMaxSize().arrowsMoveFocus(reveal),
    state,
    PaddingValues(GUTTER, 8.dp),
    horizontalArrangement = Arrangement.spacedBy(8.dp),
    verticalArrangement = Arrangement.spacedBy(20.dp),
  ) {
    item("header", { GridItemSpan(maxLineSpan) }, "header") { header() }
    if (manga.isEmpty()) item("empty", { GridItemSpan(maxLineSpan) }, "empty") { empty() }
    itemsIndexed(manga, { _, it -> it.id }, contentType = { _, _ -> "manga" }) { index, it ->
      Box(Modifier.onFocusChanged { if (it.hasFocus) focused = index }) {
        MangaCard(it, title, marked(it.id)) { onOpen(it.id) }
      }
    }
    item("end", { GridItemSpan(maxLineSpan) }, "end") { End() }
  }
}

/** What a narrow library shows beside an open manga. */
@Composable
internal fun MangaRows(
  manga: List<MangaItem>,
  marked: (Int) -> Boolean?,
  onOpen: (Int) -> Unit,
  state: LazyListState,
  header: @Composable () -> Unit,
  empty: @Composable () -> Unit,
) {
  LazyColumn(
    Modifier.fillMaxSize().arrowsMoveFocus(),
    state,
    PaddingValues(GUTTER, 8.dp),
    verticalArrangement = Arrangement.spacedBy(ListItemDefaults.SegmentedGap),
  ) {
    item("header", "header") { header() }
    if (manga.isEmpty()) item("empty", "empty") { empty() }
    itemsIndexed(manga, { _, it -> it.id }, { _, _ -> "manga" }) { index, it ->
      SegmentedListItem(
        selected = marked(it.id) == true,
        onClick = { onOpen(it.id) },
        shapes = ListItemDefaults.segmentedShapes(index, manga.size),
        leadingContent = { Cover(it.cover, it.color, Modifier.size(48.dp, 72.dp).clip(RoundedCornerShape(8.dp))) },
        supportingContent = {
          Text(
            listOfNotNull(it.progress, it.publication?.label).joinToString(" · "),
            Modifier.clearAndSetSemantics {},
          )
        },
      ) {
        Text(it.title, Modifier.semantics { contentDescription = it.spoken }, maxLines = 2, overflow = TextOverflow.Ellipsis)
      }
    }
    item("end", "end") { End() }
  }
}

/** Compose moves the focus with the arrows on Android only. */
@Composable
private fun Modifier.arrowsMoveFocus(reveal: (FocusDirection) -> Unit = {}): Modifier {
  val focus = LocalFocusManager.current
  return onKeyEvent {
      val to =
        when (it.key) {
          Key.DirectionUp -> FocusDirection.Up
          Key.DirectionDown -> FocusDirection.Down
          Key.DirectionLeft -> FocusDirection.Left
          Key.DirectionRight -> FocusDirection.Right
          else -> null
        }
      if (to == null || it.type != KeyEventType.KeyDown) return@onKeyEvent false
      reveal(to)
      focus.moveFocus(to)
    }
    .focusProperties {
      // Past the last column sits the divider, which the next arrow would move.
      onExit = {
        if (requestedFocusDirection == FocusDirection.Left || requestedFocusDirection == FocusDirection.Right)
          cancelFocusChange()
      }
    }
    .focusGroup()
}

/** Clears the system's bar and the keyboard where the navigation doesn't. */
@Composable
private fun End() {
  Spacer(Modifier.windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom)))
}
