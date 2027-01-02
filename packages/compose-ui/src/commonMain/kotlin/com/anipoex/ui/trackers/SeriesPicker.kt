package com.anipoex.ui.trackers

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.trackers.LinkChoice
import com.anipoex.shared.trackers.LinkSearch
import com.anipoex.shared.trackers.SITE
import com.anipoex.shared.trackers.Series
import com.anipoex.shared.trackers.Tracker
import com.anipoex.ui.community.NextPage
import com.anipoex.ui.detail.SheetTitle
import com.anipoex.ui.library.Cover
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.search
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.Message
import org.jetbrains.compose.resources.painterResource

/** Finds the series of a manga there; a tap on one asks before linking it. */
@Composable
internal fun ColumnScope.SeriesPicker(tracker: Tracker, search: LinkSearch, choice: LinkChoice?, onBack: () -> Unit) {
  var text by rememberSaveable { mutableStateOf(search.text) }
  val focus = LocalFocusManager.current
  val find = {
    focus.clearFocus()
    tracker.find(text)
  }
  SheetTitle(if (search.linked == null) "Link to $SITE" else "Change series") {
    Action(Res.drawable.close, "Close search", onBack)
  }
  OutlinedTextField(
    text,
    { text = it },
    Modifier.fillMaxWidth().padding(horizontal = GUTTER),
    label = { Text("Title") },
    trailingIcon = { IconButton(find) { Icon(painterResource(Res.drawable.search), "Search $SITE") } },
    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
    keyboardActions = KeyboardActions { find() },
    singleLine = true,
  )
  choice?.note?.let {
    Text(
      it,
      Modifier.padding(start = GUTTER, end = GUTTER, top = 8.dp).semantics { liveRegion = LiveRegionMode.Polite },
      color = MaterialTheme.colorScheme.run { if (choice.failed) error else onSurfaceVariant },
      style = MaterialTheme.typography.bodyMedium,
    )
  }
  val note = search.note
  val found = search.found
  if (note != null) {
    val scrolling =
      Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).fillMaxWidth().padding(vertical = 24.dp)
    val retry = if (note.retry) arrayOf("Retry" to { tracker.more(tapped = true) }) else emptyArray()
    Message(note.title, note.text.orEmpty(), *retry, modifier = scrolling)
  } else
    LazyColumn(
      Modifier.weight(1f, fill = false),
      contentPadding = PaddingValues(GUTTER),
      verticalArrangement = Arrangement.spacedBy(ListItemDefaults.SegmentedGap),
    ) {
      itemsIndexed(found.items, { _, it -> it.id }) { index, it ->
        SeriesRow(it, it.id == search.linked, index, found.items.size) { tracker.pick(it) }
      }
      item("more") { NextPage(found, "from $SITE", onMore = tracker::more) }
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun SeriesRow(series: Series, linked: Boolean, index: Int, count: Int, onPick: () -> Unit) {
  val facts = listOfNotNull(series.type, series.year, "linked now".takeIf { linked }).joinToString(" · ")
  SegmentedListItem(
    onClick = onPick,
    shapes = ListItemDefaults.segmentedShapes(index, count),
    Modifier.semantics { role = Role.Button },
    colors = ListItemDefaults.segmentedColors(containerColor = MaterialTheme.colorScheme.surfaceContainerHighest),
    leadingContent = { Cover(series.cover, null, Modifier.size(34.dp, 48.dp).clip(MaterialTheme.shapes.small)) },
    supportingContent = facts.ifEmpty { null }?.let { { Text(it) } },
  ) {
    Text(series.title, maxLines = 2, overflow = TextOverflow.Ellipsis)
  }
}
