package com.anipoex.ui.shell

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MenuDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.anipoex.shared.layout.PanePreset
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.library.ListOptions
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.apps
import com.anipoex.ui.resources.article
import com.anipoex.ui.resources.dock_to_left
import com.anipoex.ui.resources.dock_to_right
import com.anipoex.ui.resources.grid_view
import com.anipoex.ui.resources.view_list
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

private val PanePreset.icon
  get() =
    when (this) {
      PanePreset.Grid -> Res.drawable.apps
      PanePreset.Inspector -> Res.drawable.dock_to_left
      PanePreset.TwoPanes -> Res.drawable.dock_to_right
      PanePreset.Detail -> Res.drawable.article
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
    Action((panes.preset ?: PanePreset.TwoPanes).icon, "Layout") { open = true }
    DropdownMenuPopup(open, { open = false }) {
      DropdownMenuGroup(if (narrow) MenuDefaults.groupShape(0, 2) else MenuDefaults.groupShapes()) {
        Box(Modifier.padding(4.dp)) {
          Choices(
            PanePreset.entries,
            panes.preset,
            { it.label },
            { it.icon },
            enabled = { it != PanePreset.Detail || panes.manga != null },
          ) {
            open = false
            onChange(panes.preset(it))
          }
        }
      }
      if (narrow) {
        DropdownMenuGroup(MenuDefaults.groupShape(1, 2)) {
          Box(Modifier.padding(4.dp)) {
            Choices(
              listOf(true, false),
              options.narrowAsRows,
              { if (it) "Show as list" else "Show as grid" },
              { if (it) Res.drawable.view_list else Res.drawable.grid_view },
            ) {
              open = false
              onOptions(options.copy(narrowAsRows = it))
            }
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
