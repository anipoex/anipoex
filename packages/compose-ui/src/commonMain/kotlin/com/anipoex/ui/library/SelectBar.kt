package com.anipoex.ui.library

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.CheckableDropdownMenuItem
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FloatingToolbarDefaults
import androidx.compose.material3.HorizontalFloatingToolbar
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.SelectableDropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.anipoex.shared.downloads.Downloads
import com.anipoex.shared.library.Held
import com.anipoex.shared.library.Library
import com.anipoex.shared.library.Selection
import com.anipoex.shared.library.leavingLibrary
import com.anipoex.shared.sources.LibraryScan
import com.anipoex.shared.trackers.Tracker
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.today
import com.anipoex.ui.downloads.batch
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.check
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.delete
import com.anipoex.ui.resources.deselect
import com.anipoex.ui.resources.download
import com.anipoex.ui.resources.edit
import com.anipoex.ui.resources.edit_note
import com.anipoex.ui.resources.flip
import com.anipoex.ui.resources.list
import com.anipoex.ui.resources.remove
import com.anipoex.ui.resources.select_all
import com.anipoex.ui.resources.travel_explore
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.ActionGroup
import com.anipoex.ui.shell.Ask
import com.anipoex.ui.shell.Choice
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

/** In the search's place while selecting, and as tall, so the cards stay put. */
@Composable
internal fun SelectBar(selection: Selection, narrow: Boolean, shown: List<Int>, onSelect: (Selection) -> Unit) {
  Row(Modifier.height(SEARCH_HEIGHT), verticalAlignment = Alignment.CenterVertically) {
    Action(Res.drawable.close, "Close selection") { onSelect(Selection()) }
    Text(
      if (selection.picked.isEmpty()) "Select manga" else "${selection.picked.size} selected",
      Modifier.weight(1f).padding(horizontal = 8.dp).semantics { liveRegion = LiveRegionMode.Polite },
      maxLines = 2,
      style = if (narrow) MaterialTheme.typography.titleSmall else MaterialTheme.typography.titleLarge,
    )
    Action(Res.drawable.select_all, "Select all") { onSelect(selection.all(shown)) }
    Action(Res.drawable.deselect, "Deselect all") { onSelect(selection.copy(picked = emptySet())) }
    Action(Res.drawable.flip, "Invert selection") { onSelect(selection.inverted(shown)) }
  }
}

internal fun manageLists(open: () -> Unit) = Choice("Manage lists…", Res.drawable.edit, pick = open)

/** What can be done to the picked manga. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun SelectToolbar(
  library: Library,
  scan: LibraryScan,
  downloads: Downloads,
  tracker: Tracker,
  manga: Set<Int>,
  revision: Int,
  onManage: () -> Unit,
  modifier: Modifier,
) {
  // The revision, so that a change to them shows in the menus.
  val picked = remember(manga, revision) { library.picked(manga) }
  val some = picked.count > 0
  var removing by remember { mutableStateOf(false) }
  HorizontalFloatingToolbar(true, modifier, FloatingToolbarDefaults.vibrantFloatingToolbarColors()) {
    Menu(Res.drawable.list, "Status", some) { close ->
      DropdownMenuGroup(MenuDefaults.groupShapes()) {
        ListStatus.entries.forEachIndexed { at, status ->
          SelectableDropdownMenuItem(
            selected = status == picked.status,
            onClick = {
              close()
              library.setStatus(manga, status, today())
            },
            text = { Text(status.label) },
            leadingIcon = { Icon(painterResource(status.icon), null) },
            selectedLeadingIcon = { Icon(painterResource(status.icon), null) },
            shapes = MenuDefaults.itemShape(at, ListStatus.entries.size),
          )
        }
      }
    }
    Menu(Res.drawable.edit_note, "Custom lists") { close ->
      val lists = picked.lists
      if (lists.isNotEmpty())
        DropdownMenuGroup(MenuDefaults.groupShape(0, 2)) {
          lists.forEachIndexed { at, list ->
            CheckableDropdownMenuItem(
              checked = list.held == Held.All,
              onCheckedChange = {
                close()
                library.setList(manga, list.name, list.held != Held.All)
              },
              text = { Text(list.name) },
              shapes = MenuDefaults.itemShape(at, lists.size),
              modifier = Modifier.semantics { if (list.held == Held.Some) stateDescription = "Holds some of them" },
              leadingIcon = {
                if (list.held == Held.Some) Icon(painterResource(Res.drawable.remove), null) else Box(Modifier.size(24.dp))
              },
              checkedLeadingIcon = { Icon(painterResource(Res.drawable.check), null) },
              enabled = some,
            )
          }
        }
      ActionGroup(listOf(manageLists(onManage)), close, if (lists.isEmpty()) 0 else 1, if (lists.isEmpty()) 1 else 2)
    }
    Menu(Res.drawable.travel_explore, "Scan", some) { close ->
      ActionGroup(scanChoices { scan.start(everything = it, manga) }, close)
    }
    Menu(Res.drawable.download, "Downloads", some) { close ->
      ActionGroup(downloads.batch(manga, null, stored = true), close)
    }
    IconButton({ removing = true }, enabled = some) { Icon(painterResource(Res.drawable.delete), "Remove from list") }
  }
  if (removing)
    Ask(leavingLibrary(picked.count, tracker.removalNote(manga)), { removing = false }) {
      removing = false
      library.remove(manga)
    }
}

@Composable
private fun Menu(icon: DrawableResource, label: String, enabled: Boolean = true, content: @Composable (close: () -> Unit) -> Unit) {
  var open by remember { mutableStateOf(false) }
  Box {
    IconButton({ open = true }, enabled = enabled) { Icon(painterResource(icon), label) }
    DropdownMenuPopup(open, { open = false }) { content { open = false } }
  }
}
