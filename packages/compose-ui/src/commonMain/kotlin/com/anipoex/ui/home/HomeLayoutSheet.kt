package com.anipoex.ui.home

import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.anipoex.shared.home.HomeLayout
import com.anipoex.shared.home.Preset
import com.anipoex.shared.home.SavedHomeLayout
import com.anipoex.ui.detail.SheetTitle
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.shell.AdaptiveSheet
import com.anipoex.ui.shell.Choices
import com.anipoex.ui.shell.MoveMenu

/** Which sections Home shows and in which order. */
@Composable
internal fun HomeLayoutSheet(saved: SavedHomeLayout, onDismiss: () -> Unit) {
  val layout by saved.state.collectAsState()
  AdaptiveSheet(onDismiss) {
    SheetTitle("Home layout")
    LazyColumn(
      contentPadding = PaddingValues(GUTTER, 0.dp, GUTTER, GUTTER),
    ) {
      homeLayoutRows(layout, saved)
    }
  }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
internal fun LazyListScope.homeLayoutRows(layout: HomeLayout, saved: SavedHomeLayout) {
  item { Choices(Preset.entries, layout.preset, { it.label }) { saved.choose(it) } }
  item {
    Text(
      layout.note,
      Modifier.padding(4.dp, 8.dp, 4.dp, 16.dp).semantics { liveRegion = LiveRegionMode.Polite },
      color = MaterialTheme.colorScheme.onSurfaceVariant,
      style = MaterialTheme.typography.bodyMedium,
    )
  }
  itemsIndexed(layout.order, { _, it -> it }) { index, it ->
    SegmentedListItem(
      checked = it in layout.on,
      onCheckedChange = { _ -> saved.toggle(it) },
      shapes = ListItemDefaults.segmentedShapes(index, layout.order.size),
      Modifier.animateItem().padding(bottom = ListItemDefaults.SegmentedGap).semantics { role = Role.Switch },
      supportingContent = it.source?.let { { Text(it) } },
      trailingContent = {
        Row(verticalAlignment = Alignment.CenterVertically) {
          Switch(it in layout.on, null)
          MoveMenu(it.title, index, layout.order.lastIndex) { to -> saved.move(it, to) }
        }
      },
    ) {
      Text(it.title)
    }
  }
}
