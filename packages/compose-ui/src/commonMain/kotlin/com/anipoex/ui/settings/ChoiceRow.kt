package com.anipoex.ui.settings

import androidx.compose.foundation.clickable
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.SelectableDropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.check
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

/** A setting with a few values, picked from a menu. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun <T> ChoiceRow(
  title: String,
  note: String?,
  icon: DrawableResource,
  values: List<T>,
  value: T,
  label: (T) -> String,
  onPick: (T) -> Unit,
) {
  var open by remember { mutableStateOf(false) }
  ListItem(
    headlineContent = { Text(title) },
    Modifier.clickable(role = Role.DropdownList) { open = true },
    supportingContent = note?.let { { Text(it) } },
    leadingContent = { Icon(painterResource(icon), null) },
    trailingContent = {
      Text(label(value), style = MaterialTheme.typography.labelLarge)
      DropdownMenuPopup(open, { open = false }) {
        DropdownMenuGroup(MenuDefaults.groupShapes()) {
          values.forEachIndexed { at, it ->
            SelectableDropdownMenuItem(
              selected = it == value,
              onClick = {
                open = false
                onPick(it)
              },
              text = { Text(label(it)) },
              shapes = MenuDefaults.itemShape(at, values.size),
              selectedLeadingIcon = { Icon(painterResource(Res.drawable.check), null) },
            )
          }
        }
      }
    },
  )
}
