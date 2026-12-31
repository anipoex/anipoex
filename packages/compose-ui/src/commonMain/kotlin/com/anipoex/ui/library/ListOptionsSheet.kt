package com.anipoex.ui.library

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.material3.TriStateCheckbox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.unit.dp
import com.anipoex.shared.library.ListOptions
import com.anipoex.shared.library.SortBy
import com.anipoex.shared.library.TitlePosition
import com.anipoex.shared.library.Tri
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_downward
import com.anipoex.ui.resources.arrow_upward
import com.anipoex.ui.resources.calendar_today
import com.anipoex.ui.resources.fiber_new
import com.anipoex.ui.resources.menu_book
import com.anipoex.ui.resources.sort_by_alpha
import com.anipoex.ui.resources.star
import com.anipoex.ui.resources.update
import com.anipoex.ui.shell.AdaptiveSheet
import com.anipoex.ui.shell.Choices
import org.jetbrains.compose.resources.painterResource

private val SortBy.icon
  get() =
    when (this) {
      SortBy.Title -> Res.drawable.sort_by_alpha
      SortBy.Unread -> Res.drawable.fiber_new
      SortBy.Chapters -> Res.drawable.menu_book
      SortBy.Updated -> Res.drawable.update
      SortBy.Added -> Res.drawable.calendar_today
      SortBy.Score -> Res.drawable.star
    }

private enum class OptionsTab { Filter, Sort, Display }

/** [width] is the library's, which the column counts depend on. */
@Composable
internal fun ListOptionsSheet(
  options: ListOptions,
  width: Int,
  onChange: (ListOptions) -> Unit,
  onDismiss: () -> Unit,
) {
  var tab by rememberSaveable { mutableStateOf(OptionsTab.Filter) }
  AdaptiveSheet(onDismiss) {
    Column(Modifier.padding(horizontal = GUTTER)) {
      Choices(OptionsTab.entries, tab, { it.name }) { tab = it }
      Column(
        Modifier.verticalScroll(rememberScrollState()).padding(vertical = GUTTER),
        Arrangement.spacedBy(ListItemDefaults.SegmentedGap),
      ) {
        when (tab) {
          OptionsTab.Filter -> {
            FilterRow("Unread", 0, options.unread) { onChange(options.copy(unread = it)) }
            FilterRow("Started", 1, options.started) { onChange(options.copy(started = it)) }
            FilterRow("Downloaded", 2, options.downloaded) { onChange(options.copy(downloaded = it)) }
            FilterRow("Completed", 3, options.completed) { onChange(options.copy(completed = it)) }
          }
          OptionsTab.Sort ->
            SortBy.entries.forEach { by ->
              SortRow(by, options.ascending.takeIf { options.sort == by }) { onChange(options.sortedBy(by)) }
            }
          OptionsTab.Display -> {
            Caption("Columns")
            Choices(listOf(-1, 0, 1), options.density, { "${options.columns(width, it)}" }) {
              onChange(options.copy(density = it))
            }
            Caption("Title")
            Choices(TitlePosition.entries, options.title, { it.name }) { onChange(options.copy(title = it)) }
          }
        }
      }
    }
  }
}

@Composable
private fun Caption(text: String) {
  Text(
    text,
    Modifier.padding(top = 8.dp, bottom = 4.dp),
    color = MaterialTheme.colorScheme.onSurfaceVariant,
    style = MaterialTheme.typography.labelLarge,
  )
}

@Composable
private fun FilterRow(label: String, index: Int, state: Tri, onChange: (Tri) -> Unit) {
  val colors = MaterialTheme.colorScheme
  SegmentedListItem(
    onClick = { onChange(state.next) },
    shapes = ListItemDefaults.segmentedShapes(index, 4),
    Modifier.semantics { stateDescription = state.label },
    leadingContent = {
      TriStateCheckbox(
        when (state) {
          Tri.Any -> ToggleableState.Off
          Tri.Include -> ToggleableState.On
          Tri.Exclude -> ToggleableState.Indeterminate
        },
        onClick = null,
        colors =
          if (state == Tri.Exclude) CheckboxDefaults.colors(colors.error, checkmarkColor = colors.onError)
          else CheckboxDefaults.colors(),
      )
    },
    trailingContent = { if (state != Tri.Any) Text(state.label, Modifier.clearAndSetSemantics {}) },
  ) {
    Text(label)
  }
}

/** No `selected`: TalkBack can't press a chosen one, and here that reverses it. */
@Composable
private fun SortRow(by: SortBy, ascending: Boolean?, onClick: () -> Unit) {
  val direction = ascending?.let { if (it) "Ascending" else "Descending" }
  SegmentedListItem(
    onClick = onClick,
    shapes = ListItemDefaults.segmentedShapes(by.ordinal, SortBy.entries.size),
    Modifier.semantics { direction?.let { stateDescription = it } },
    leadingContent = { Icon(painterResource(by.icon), null) },
    trailingContent = {
      ascending?.let {
        Icon(painterResource(if (it) Res.drawable.arrow_upward else Res.drawable.arrow_downward), null)
      }
    },
    colors =
      if (ascending == null) ListItemDefaults.segmentedColors()
      else
        ListItemDefaults.segmentedColors(
          containerColor = MaterialTheme.colorScheme.secondaryContainer,
          contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
        ),
  ) {
    Text(by.label)
  }
}
