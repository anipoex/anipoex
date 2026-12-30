package com.anipoex.ui.settings

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.SelectableDropdownMenuItem
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.anipoex.shared.extensions.Language
import com.anipoex.shared.sources.SourceOptions
import com.anipoex.shared.sources.slowSkipLabel
import com.anipoex.shared.sources.slowSkips
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_downward
import com.anipoex.ui.resources.arrow_upward
import com.anipoex.ui.resources.check
import com.anipoex.ui.resources.hourglass
import com.anipoex.ui.resources.manage_search
import com.anipoex.ui.resources.more_vert
import com.anipoex.ui.resources.vertical_align_top
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.ActionMenu
import com.anipoex.ui.shell.Choice
import org.jetbrains.compose.resources.painterResource

/** How a manga gets its source by itself. */
internal fun LazyListScope.sourceSettings(
  options: SourceOptions,
  onAutoPick: (Boolean) -> Unit,
  onSlowSkip: (seconds: Int) -> Unit,
  onMove: (language: String, to: Int) -> Unit,
) {
  item("sources") { Heading("Sources") }
  item("auto-pick") {
    ListItem(
      headlineContent = { Text("Auto-pick a source") },
      Modifier.toggleable(options.autoPick, role = Role.Switch, onValueChange = onAutoPick),
      supportingContent = { Text(options.autoPickNote) },
      leadingContent = { Icon(painterResource(Res.drawable.manage_search), null) },
      trailingContent = { Switch(options.autoPick, null) },
    )
  }
  item("slow-skip") { SlowSkip(options, onSlowSkip) }
  item("languages") { Heading("Languages") }
  itemsIndexed(options.languages, { _, it -> "language-${it.code}" }) { index, it ->
    ListItem(
      headlineContent = { Text(it.name) },
      Modifier.animateItem(),
      trailingContent =
        if (options.languages.size < 2) null else ({ MoveMenu(it, index, options.languages.lastIndex, onMove) }),
    )
  }
  item("languages-note") {
    Text(
      options.languagesNote,
      Modifier.padding(16.dp, 4.dp, 16.dp, 16.dp),
      color = MaterialTheme.colorScheme.onSurfaceVariant,
      style = MaterialTheme.typography.bodySmall,
    )
  }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun SlowSkip(options: SourceOptions, onPick: (seconds: Int) -> Unit) {
  var open by remember { mutableStateOf(false) }
  ListItem(
    headlineContent = { Text("Skip slow sources") },
    Modifier.clickable(role = Role.DropdownList) { open = true },
    supportingContent = { Text(options.slowSkipNote) },
    leadingContent = { Icon(painterResource(Res.drawable.hourglass), null) },
    trailingContent = {
      Text(slowSkipLabel(options.slowSkip), style = MaterialTheme.typography.labelLarge)
      DropdownMenuPopup(open, { open = false }) {
        DropdownMenuGroup(MenuDefaults.groupShapes()) {
          slowSkips.forEachIndexed { at, seconds ->
            SelectableDropdownMenuItem(
              selected = seconds == options.slowSkip,
              onClick = {
                open = false
                onPick(seconds)
              },
              text = { Text(slowSkipLabel(seconds)) },
              shapes = MenuDefaults.itemShape(at, slowSkips.size),
              selectedLeadingIcon = { Icon(painterResource(Res.drawable.check), null) },
            )
          }
        }
      }
    },
  )
}

/** Material has no drag to reorder a list. */
@Composable
private fun MoveMenu(language: Language, at: Int, last: Int, onMove: (String, Int) -> Unit) {
  var open by remember { mutableStateOf(false) }
  Box {
    Action(Res.drawable.more_vert, "Move ${language.name}") { open = true }
    ActionMenu(
      open,
      { open = false },
      listOf(
        Choice("Move up", Res.drawable.arrow_upward, at > 0) { onMove(language.code, at - 1) },
        Choice("Move down", Res.drawable.arrow_downward, at < last) { onMove(language.code, at + 1) },
        Choice("Move to top", Res.drawable.vertical_align_top, at > 0) { onMove(language.code, 0) },
      ),
    )
  }
}
