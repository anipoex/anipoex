package com.anipoex.ui.search

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.AssistChip
import androidx.compose.material3.AssistChipDefaults
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.SelectableDropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.anipoex.shared.library.Selection
import com.anipoex.shared.search.SearchFormat
import com.anipoex.shared.search.SearchParams
import com.anipoex.shared.search.SearchState
import com.anipoex.ui.community.NextPage
import com.anipoex.ui.library.CardActions
import com.anipoex.ui.library.ChipRow
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.library.MangaGrid
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_drop_down
import com.anipoex.ui.resources.check
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.filter_list
import com.anipoex.ui.shell.Message
import com.anipoex.ui.shell.PickChip
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun Results(model: SearchModel, state: SearchState, grid: LazyGridState, onOpen: (Int) -> Unit) {
  val search = model.search
  val params = state.params ?: return
  val found = state.found
  val options by model.options.state.collectAsState()
  var filtering by rememberSaveable { mutableStateOf(false) }

  val ids = remember(found.items) { found.items.map { it.id } }
  val actions = CardActions(Selection(), ids, scan = null, onSelect = {}, model::adding, onOpen = onOpen)
  val chips = rememberLazyListState()
  val header =
    @Composable {
      Column(Modifier.padding(bottom = 4.dp), Arrangement.spacedBy(4.dp)) {
        ChipRow(chips) {
          items(listOf(null) + SearchFormat.entries) { format ->
            PickChip(format?.label ?: "All", format == params.format) { search.open(params.copy(format = format)) }
          }
          item {
            PickChip("For you", params.recommended) { search.open(params.copy(recommended = !params.recommended)) }
          }
          item { FiltersChip(params.filters.size) { filtering = true } }
          item { SortChip(params, search::open) }
        }
        // Their own row, or they would sit off screen past the order.
        if (params.removable.isNotEmpty())
          ChipRow {
            items(params.removable) { filter ->
              SetChip(filter.label, "Remove ${filter.label}", { ChipIcon(Res.drawable.close) }) {
                search.open(filter.without)
              }
            }
          }
      }
    }
  if (found.items.isNotEmpty())
    BoxWithConstraints(Modifier.fillMaxSize()) {
      val width = maxWidth.value.toInt()
      MangaGrid(
        found.items,
        width,
        options.columns(width),
        options.title,
        { null },
        actions,
        grid,
        end = { NextPage(found, "manga", onMore = search::more) },
        header = header,
      )
    }
  else
    Column(Modifier.padding(GUTTER, 8.dp)) {
      header()
      when {
        found.ended && params.recommended ->
          if (params == SearchParams(recommended = true))
            Message("Nothing to suggest yet", "Open a manga you read and its suggestions show up here.")
          else
            Message(
              "No recommendations match",
              if (params.text.isEmpty()) "Try other filters, or turn them off."
              else "None match “${params.text}”. Try other words or filters.",
              "Search AniList" to { search.open(params.copy(recommended = false)) },
            )
        found.ended ->
          Message(
            "Nothing on AniList",
            if (params.text.isEmpty()) "No manga match these filters." else "No manga match “${params.text}”.",
          )
        found.failed || found.paused ->
          Message(
            "Couldn't search AniList",
            "Check your connection and try again.",
            "Retry" to { search.more(tapped = true) },
          )
        else -> Box(Modifier.fillMaxSize(), Alignment.Center) { LoadingIndicator() }
      }
    }
  if (filtering) FiltersSheet(params, search::open) { filtering = false }
}

@Composable
private fun ChipIcon(icon: DrawableResource) =
  Icon(painterResource(icon), null, Modifier.size(AssistChipDefaults.IconSize))

/** It opens the sheet, so it isn't a toggle, but it looks chosen while any is on. */
@Composable
private fun FiltersChip(on: Int, onClick: () -> Unit) {
  if (on > 0) SetChip("Filters · $on", "Filters, $on set", null, { ChipIcon(Res.drawable.check) }, onClick)
  else
    AssistChip(
      onClick,
      { Text("Filters") },
      Modifier.semantics { contentDescription = "Filters" },
      leadingIcon = { ChipIcon(Res.drawable.filter_list) },
    )
}

/** Filled as a chosen one. An `InputChip` would be read out as checked. */
@Composable
private fun SetChip(
  label: String,
  spoken: String,
  trailingIcon: (@Composable () -> Unit)?,
  leadingIcon: (@Composable () -> Unit)? = null,
  onClick: () -> Unit,
) {
  val colors = MaterialTheme.colorScheme
  AssistChip(
    onClick,
    { Text(label) },
    Modifier.semantics { contentDescription = spoken },
    leadingIcon = leadingIcon,
    trailingIcon = trailingIcon,
    colors =
      AssistChipDefaults.assistChipColors(
        colors.secondaryContainer,
        colors.onSecondaryContainer,
        colors.onSecondaryContainer,
        colors.onSecondaryContainer,
      ),
    border = null,
  )
}

@Composable
private fun SortChip(params: SearchParams, onChange: (SearchParams) -> Unit) {
  var open by remember { mutableStateOf(false) }
  Box {
    AssistChip(
      { open = true },
      { Text(params.order.label) },
      Modifier.semantics { contentDescription = "Sort: ${params.order.label}" },
      trailingIcon = { ChipIcon(Res.drawable.arrow_drop_down) },
    )
    PickMenu(open, { open = false }, params.sorts, params.order, { it.label }) { onChange(params.copy(sort = it)) }
  }
}

/** A menu with one of [all] chosen. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun <T> PickMenu(
  open: Boolean,
  onClose: () -> Unit,
  all: List<T>,
  chosen: T,
  label: (T) -> String,
  onPick: (T) -> Unit,
) {
  DropdownMenuPopup(open, onClose) {
    DropdownMenuGroup(MenuDefaults.groupShapes()) {
      all.forEachIndexed { index, it ->
        SelectableDropdownMenuItem(
          selected = it == chosen,
          onClick = {
            onClose()
            onPick(it)
          },
          text = { Text(label(it)) },
          shapes = MenuDefaults.itemShape(index, all.size),
          selectedLeadingIcon = { Icon(painterResource(Res.drawable.check), null) },
        )
      }
    }
  }
}
