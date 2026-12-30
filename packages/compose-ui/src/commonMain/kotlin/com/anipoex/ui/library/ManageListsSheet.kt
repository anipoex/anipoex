package com.anipoex.ui.library

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.anipoex.shared.library.Library
import com.anipoex.shared.library.MangaList
import com.anipoex.shared.library.leavingList
import com.anipoex.ui.detail.SheetTitle
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.delete
import com.anipoex.ui.resources.edit
import com.anipoex.ui.resources.more_vert
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.ActionMenu
import com.anipoex.ui.shell.AdaptiveSheet
import com.anipoex.ui.shell.Ask
import com.anipoex.ui.shell.Choice
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.painterResource

/** The custom lists: make, rename and delete them. [onDelete] answers why it couldn't, or null. */
@Composable
internal fun ManageListsSheet(
  library: Library,
  lists: List<MangaList>,
  onDelete: suspend (MangaList) -> String?,
  onDismiss: () -> Unit,
) {
  val names = lists.map { it.title }
  var renaming by remember { mutableStateOf<String?>(null) }
  var asking by remember { mutableStateOf<MangaList?>(null) }
  var deleting by remember { mutableStateOf<String?>(null) }
  var problem by remember { mutableStateOf<String?>(null) }
  val scope = rememberCoroutineScope()

  AdaptiveSheet(onDismiss) { close ->
    SheetTitle("Custom lists") { Action(Res.drawable.close, "Close", close) }
    Column(Modifier.padding(horizontal = GUTTER)) {
      Text(
        "Custom lists group manga already on your list. Deleting one keeps its manga under their status.",
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
      )
      key(renaming) {
        val from = renaming
        if (from == null) ListNameField(names, library::createList)
        else ListNameField(names, { library.renameList(from, it) }, from, { renaming = null }) { renaming = null }
      }
      problem?.let {
        Text(
          it,
          Modifier.padding(top = 8.dp).semantics { liveRegion = LiveRegionMode.Assertive },
          color = MaterialTheme.colorScheme.error,
        )
      }
    }
    LazyColumn(
      contentPadding = PaddingValues(GUTTER),
      verticalArrangement = Arrangement.spacedBy(ListItemDefaults.SegmentedGap),
    ) {
      if (lists.isEmpty()) item { NoLists() }
      itemsIndexed(lists, { _, it -> it.key }) { index, list ->
        ListRow(
          list,
          index,
          lists.size,
          enabled = deleting == null && renaming == null,
          deleting = deleting == list.key,
          onRename = { renaming = list.title },
          onDelete = { asking = list },
        )
      }
    }
  }
  asking?.let { list ->
    Ask(leavingList(list), { asking = null }) {
      asking = null
      deleting = list.key
      scope.launch {
        problem = onDelete(list)
        deleting = null
      }
    }
  }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun ListRow(
  list: MangaList,
  index: Int,
  count: Int,
  enabled: Boolean,
  deleting: Boolean,
  onRename: () -> Unit,
  onDelete: () -> Unit,
) {
  var open by remember { mutableStateOf(false) }
  SegmentedListItem(
    onClick = { open = true },
    shapes = ListItemDefaults.segmentedShapes(index, count),
    enabled = enabled,
    supportingContent = { Text("${list.count} manga") },
    trailingContent = {
      if (deleting) LoadingIndicator(Modifier.size(24.dp)) else Icon(painterResource(Res.drawable.more_vert), null)
      ActionMenu(
        open,
        { open = false },
        listOf(Choice("Rename", Res.drawable.edit, pick = onRename), Choice("Delete", Res.drawable.delete, pick = onDelete)),
      )
    },
  ) {
    Text(list.title)
  }
}

@Composable
private fun NoLists() {
  Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
    Text("No custom lists yet", style = MaterialTheme.typography.titleMedium)
    Text(
      "Name a list, then add manga to it from their tracking sheet.",
      color = MaterialTheme.colorScheme.onSurfaceVariant,
      style = MaterialTheme.typography.bodyMedium,
    )
  }
}
