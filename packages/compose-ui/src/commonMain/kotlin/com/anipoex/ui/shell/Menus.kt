package com.anipoex.ui.shell

import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

internal class Choice(val label: String, val icon: DrawableResource, val enabled: Boolean = true, val pick: () -> Unit)

/** A menu of actions in groups; the empty ones are left out. */
@Composable
internal fun ActionMenu(open: Boolean, onClose: () -> Unit, vararg groups: List<Choice>) {
  val shown = groups.filter { it.isNotEmpty() }
  DropdownMenuPopup(open, onClose) {
    // The default is a sheet's own colour.
    val color = MaterialTheme.colorScheme.surfaceContainerHigh
    shown.forEachIndexed { at, group -> ActionGroup(group, onClose, at, shown.size, color) }
  }
}

/** The group [at] of the [of] in its menu. */
@Composable
internal fun ActionGroup(
  choices: List<Choice>,
  onClose: () -> Unit,
  at: Int = 0,
  of: Int = 1,
  color: Color = MenuDefaults.groupStandardContainerColor,
) {
  DropdownMenuGroup(
    if (of == 1) MenuDefaults.groupShapes() else MenuDefaults.groupShape(at, of),
    containerColor = color,
  ) {
    choices.forEachIndexed { index, it ->
      DropdownMenuItem(
        onClick = {
          onClose()
          it.pick()
        },
        text = { Text(it.label) },
        shape = MenuDefaults.itemShape(index, choices.size).shape,
        enabled = it.enabled,
        leadingIcon = { Icon(painterResource(it.icon), null) },
      )
    }
  }
}
