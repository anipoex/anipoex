package com.anipoex.ui.library

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ButtonGroupDefaults
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Text
import androidx.compose.material3.ToggleButton
import androidx.compose.material3.TriStateCheckbox
import androidx.compose.material3.rememberBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.role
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
import org.jetbrains.compose.resources.painterResource

private enum class OptionsTab { Filter, Sort, Display }

/** [width] is the library's, which the column counts depend on. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun ListOptionsSheet(
  options: ListOptions,
  width: Int,
  onChange: (ListOptions) -> Unit,
  onDismiss: () -> Unit,
) {
  var tab by rememberSaveable { mutableStateOf(OptionsTab.Filter) }
  // Always whole: half open, Sort hides its last rows.
  val sheet = rememberBottomSheetState(SheetValue.Hidden, setOf(SheetValue.Hidden, SheetValue.Expanded))
  ModalBottomSheet(onDismiss, sheetState = sheet) {
    Column(Modifier.padding(horizontal = GUTTER)) {
      Choices(OptionsTab.entries, tab, { it.name }) { tab = it }
      Column(
        Modifier.verticalScroll(rememberScrollState()).padding(vertical = GUTTER),
        Arrangement.spacedBy(ListItemDefaults.SegmentedGap),
      ) {
        when (tab) {
          OptionsTab.Filter -> {
            FilterRow("Started", 0, options.started) { onChange(options.copy(started = it)) }
            FilterRow("Completed", 1, options.completed) { onChange(options.copy(completed = it)) }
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

/** A connected button group with one choice. */
@Composable
private fun <T> Choices(all: List<T>, chosen: T, label: (T) -> String, onChange: (T) -> Unit) {
  Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(ButtonGroupDefaults.ConnectedSpaceBetween)) {
    all.forEachIndexed { index, it ->
      ToggleButton(
        checked = it == chosen,
        onCheckedChange = { _ -> onChange(it) },
        Modifier.weight(1f).semantics { role = Role.RadioButton },
        shapes =
          when (index) {
            0 -> ButtonGroupDefaults.connectedLeadingButtonShapes()
            all.lastIndex -> ButtonGroupDefaults.connectedTrailingButtonShapes()
            else -> ButtonGroupDefaults.connectedMiddleButtonShapes()
          },
      ) {
        Text(label(it), maxLines = 1)
      }
    }
  }
}

@Composable
private fun FilterRow(label: String, index: Int, state: Tri, onChange: (Tri) -> Unit) {
  val colors = MaterialTheme.colorScheme
  SegmentedListItem(
    onClick = { onChange(state.next) },
    shapes = ListItemDefaults.segmentedShapes(index, 2),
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
