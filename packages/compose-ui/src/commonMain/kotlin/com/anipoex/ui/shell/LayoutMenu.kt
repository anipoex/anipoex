package com.anipoex.ui.shell

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.SelectableDropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.anipoex.shared.layout.PanePreset
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.library.ListOptions
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.dock_to_left
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

private val PanePreset.label
  get() =
    when (this) {
      PanePreset.Grid -> "Grid only"
      PanePreset.Inspector -> "With inspector"
      PanePreset.TwoPanes -> "Two panes"
      PanePreset.Detail -> "Full detail"
    }

/** Where the divider goes and, for a narrow library, what it shows. */
@Composable
internal fun LayoutMenu(
  panes: Panes,
  options: ListOptions,
  onOptions: (ListOptions) -> Unit,
  onChange: (Panes) -> Unit,
) {
  var open by remember { mutableStateOf(false) }
  val narrow = panes.libraryIsNarrow
  Box {
    Action(Res.drawable.dock_to_left, "Layout") { open = true }
    DropdownMenuPopup(open, { open = false }) {
      DropdownMenuGroup(if (narrow) MenuDefaults.groupShape(0, 2) else MenuDefaults.groupShapes()) {
        PanePreset.entries.forEachIndexed { index, preset ->
          SelectableDropdownMenuItem(
            selected = panes.preset == preset,
            onClick = {
              open = false
              onChange(panes.preset(preset))
            },
            text = { Text(preset.label) },
            shapes = MenuDefaults.itemShape(index, PanePreset.entries.size),
            enabled = preset != PanePreset.Detail || panes.manga != null,
          )
        }
      }
      if (narrow) {
        DropdownMenuGroup(MenuDefaults.groupShape(1, 2)) {
          listOf(true to "Show as list", false to "Show as grid").forEachIndexed { index, (rows, label) ->
            SelectableDropdownMenuItem(
              selected = options.narrowAsRows == rows,
              onClick = {
                open = false
                onOptions(options.copy(narrowAsRows = rows))
              },
              text = { Text(label) },
              shapes = MenuDefaults.itemShape(index, 2),
            )
          }
        }
      }
    }
  }
}

@Composable
internal fun Action(icon: DrawableResource, label: String, onClick: () -> Unit) {
  IconButton(onClick) { Icon(painterResource(icon), label) }
}
