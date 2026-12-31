package com.anipoex.ui.library

import androidx.compose.animation.core.FiniteAnimationSpec
import androidx.compose.foundation.focusGroup
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.size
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
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.isMetaPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.library.TitlePosition
import com.anipoex.ui.downloads.DownloadsBadge
import com.anipoex.ui.shell.ListEnd
import kotlinx.coroutines.delay

internal val GUTTER = 16.dp

/** From these columns on, a cover is short of room for its badges. */
private const val DENSE = 4

/** The floating toolbar and the gaps around it. */
internal val SELECT_TOOLBAR = 88.dp

/** [header] and [end] scroll with the list. */
@Composable
internal fun MangaGrid(
  manga: List<MangaItem>,
  width: Int,
  columns: Int,
  title: TitlePosition,
  marked: (Int) -> Boolean?,
  actions: CardActions,
  state: LazyGridState,
  end: @Composable () -> Unit = {},
  header: @Composable () -> Unit,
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
  val move = rememberMove(width)
  LazyVerticalGrid(
    GridCells.Fixed(columns),
    Modifier.fillMaxSize().arrowsMoveFocus(actions::all, reveal),
    state,
    PaddingValues(GUTTER, 8.dp),
    horizontalArrangement = Arrangement.spacedBy(8.dp),
    verticalArrangement = Arrangement.spacedBy(if (title == TitlePosition.Over) 8.dp else 20.dp),
  ) {
    item("header", { GridItemSpan(maxLineSpan) }, "header") { header() }
    itemsIndexed(manga, { _, it -> it.id }, contentType = { _, _ -> "manga" }) { index, it ->
      Box(Modifier.animateItem(placementSpec = move).onFocusChanged { if (it.hasFocus) focused = index }) {
        Actionable(it, actions, Modifier) { onMenu ->
          MangaCard(it, title, marked(it.id), actions.picked(it.id), onMenu, columns >= DENSE) { actions.tap(it.id) }
        }
      }
    }
    item("end", { GridItemSpan(maxLineSpan) }, "end") {
      Column {
        end()
        ListEnd(if (actions.selection.active) SELECT_TOOLBAR else 0.dp)
      }
    }
  }
}

/** What a narrow library shows beside an open manga. */
@Composable
internal fun MangaRows(
  manga: List<MangaItem>,
  width: Int,
  marked: (Int) -> Boolean?,
  actions: CardActions,
  state: LazyListState,
  header: @Composable () -> Unit,
) {
  val move = rememberMove(width)
  LazyColumn(
    Modifier.fillMaxSize().arrowsMoveFocus(actions::all),
    state,
    PaddingValues(GUTTER, 8.dp),
    verticalArrangement = Arrangement.spacedBy(ListItemDefaults.SegmentedGap),
  ) {
    item("header", "header") { header() }
    itemsIndexed(manga, { _, it -> it.id }, { _, _ -> "manga" }) { index, it ->
      val picked = actions.picked(it.id)
      Actionable(it, actions, Modifier.animateItem(placementSpec = move)) { onMenu ->
        SegmentedListItem(
          selected = picked ?: (marked(it.id) == true),
          onClick = { actions.tap(it.id) },
          shapes = ListItemDefaults.segmentedShapes(index, manga.size),
          leadingContent = {
            Box(contentAlignment = Alignment.Center) {
              Cover(it.cover, it.color, Modifier.size(48.dp, 72.dp).clip(RoundedCornerShape(8.dp)))
              picked?.let { PickMark(it) }
            }
          },
          supportingContent = {
            Text(
              listOfNotNull(it.progress, it.publication?.label).joinToString(" · "),
              Modifier.clearAndSetSemantics {},
            )
          },
          trailingContent =
            if (it.unread == null && !it.scanning && it.downloaded == 0) null
            else
              ({
                Row(Modifier.clearAndSetSemantics {}, Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
                  DownloadsBadge(it.downloaded)
                  NewsBadge(it)
                }
              }),
          onLongClick = onMenu,
          onLongClickLabel = "Show actions",
          colors = ListItemDefaults.segmentedColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
        ) {
          Text(it.title, Modifier.semantics { contentDescription = it.spoken }, maxLines = 2, overflow = TextOverflow.Ellipsis)
        }
      }
    }
    item("end", "end") {
      ListEnd(if (actions.selection.active) SELECT_TOOLBAR else 0.dp)
    }
  }
}

/** Cards slide to a new order, but follow the divider at once. */
@Composable
private fun rememberMove(width: Int): FiniteAnimationSpec<IntOffset>? {
  var still by remember(width) { mutableStateOf(false) }
  LaunchedEffect(width) {
    // The divider itself slides to where a button sends it.
    delay(600)
    still = true
  }
  return if (still) MaterialTheme.motionScheme.defaultSpatialSpec() else null
}

/** Compose moves the focus with the arrows on Android only; Ctrl+A picks them all. */
@Composable
private fun Modifier.arrowsMoveFocus(onAll: () -> Unit, reveal: (FocusDirection) -> Unit = {}): Modifier {
  val focus = LocalFocusManager.current
  return onKeyEvent {
      if (it.key == Key.A && (it.isCtrlPressed || it.isMetaPressed)) {
        if (it.type == KeyEventType.KeyDown) onAll()
        return@onKeyEvent true
      }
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
