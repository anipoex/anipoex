package com.anipoex.ui.search

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.search.MangaSearch
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.schedule
import com.anipoex.ui.resources.search
import com.anipoex.ui.shell.ListEnd
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

/** While typing, which asks nothing: the [draft] itself, then the recent searches that hold it. */
@Composable
internal fun Suggestions(search: MangaSearch, draft: String, onForget: () -> Unit, onSubmit: (String) -> Unit) {
  val recent by search.recent.collectAsState()
  val matching = remember(recent, draft) { search.matching(draft) }
  LazyColumn(
    Modifier.fillMaxSize(),
    contentPadding = PaddingValues(GUTTER, 8.dp),
    verticalArrangement = Arrangement.spacedBy(ListItemDefaults.SegmentedGap),
  ) {
    item("draft") { Suggestion("Search “$draft”", "On AniList", Res.drawable.search, 0, 1) { onSubmit(draft) } }
    if (matching.isEmpty()) return@LazyColumn
    item("recent") {
      Row(Modifier.padding(start = 4.dp, top = 16.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(
          "Recent",
          Modifier.weight(1f).semantics { heading() },
          color = MaterialTheme.colorScheme.primary,
          style = MaterialTheme.typography.titleSmall,
        )
        TextButton(onForget) { Text("Clear") }
      }
    }
    itemsIndexed(matching, { _, it -> "text:$it" }) { index, it ->
      Suggestion(it, null, Res.drawable.schedule, index, matching.size) { onSubmit(it) }
    }
    item("end") { ListEnd(0.dp) }
  }
}

@Composable
private fun Suggestion(
  text: String,
  note: String?,
  icon: DrawableResource,
  index: Int,
  count: Int,
  onClick: () -> Unit,
) {
  SegmentedListItem(
    onClick = onClick,
    shapes = ListItemDefaults.segmentedShapes(index, count),
    Modifier.semantics { role = Role.Button },
    leadingContent = { Icon(painterResource(icon), null) },
    supportingContent = note?.let { { Text(it) } },
    colors = ListItemDefaults.segmentedColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
  ) {
    Text(text, maxLines = 1, overflow = TextOverflow.Ellipsis)
  }
}
