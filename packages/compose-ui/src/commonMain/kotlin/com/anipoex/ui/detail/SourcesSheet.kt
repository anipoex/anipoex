package com.anipoex.ui.detail

import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.isSecondaryPressed
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.anipoex.shared.sources.SourceItem
import com.anipoex.shared.sources.SourceRow
import com.anipoex.shared.sources.Sources
import com.anipoex.shared.sources.Tone
import com.anipoex.ui.community.Avatar
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.library.shade
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.deselect
import com.anipoex.ui.resources.error
import com.anipoex.ui.resources.language
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.ActionMenu
import com.anipoex.ui.shell.AdaptiveSheet
import com.anipoex.ui.shell.Choice
import com.anipoex.ui.shell.Message
import com.anipoex.ui.shell.SearchField
import com.anipoex.ui.shell.open
import kotlinx.coroutines.launch

/** Every source, the best to read from first; a tap chooses it and closes. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun SourcesSheet(sources: Sources, onDismiss: () -> Unit) {
  val state by sources.state.collectAsState()
  val search = rememberTextFieldState()
  val focus = remember { FocusRequester() }
  var failed by remember { mutableStateOf<SourceRow?>(null) }
  LaunchedEffect(sources) { sources.loadIcons() }

  AdaptiveSheet(onDismiss) { close ->
    SheetTitle("Sources (${state.sources.size})", state.reading) { Action(Res.drawable.close, "Close", close) }
    val shown = state.find(search.text.toString()).sources
    if (state.sources.isNotEmpty())
      Box(Modifier.padding(horizontal = GUTTER - 8.dp)) { SearchField(search, "Search sources", true, focus) {} }
    if (shown.isEmpty()) {
      val none = state.sources.isEmpty()
      Message(
        if (none) "No sources installed" else "No sources found",
        if (none) "Install an extension from the Extensions tab." else "No source has that name.",
        modifier = Modifier.fillMaxWidth().padding(vertical = 24.dp),
      )
    } else
      LazyColumn(
        Modifier.selectableGroup(),
        contentPadding = PaddingValues(GUTTER),
        verticalArrangement = Arrangement.spacedBy(ListItemDefaults.SegmentedGap),
      ) {
        itemsIndexed(shown, { _, it -> it.source.id }) { index, it ->
          SourceLine(it, sources, index, shown.size, Modifier.animateItem(), { failed = it }) {
            sources.choose(it.source.id)
            close()
          }
        }
      }
  }
  failed?.let {
    AlertDialog(
      onDismissRequest = { failed = null },
      confirmButton = { TextButton({ failed = null }) { Text("Close") } },
      title = { Text("Couldn't read ${it.source.name}") },
      text = { Text(it.error.orEmpty()) },
    )
  }
}

/** A long press or a right click opens its menu. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun SourceLine(
  row: SourceRow,
  sources: Sources,
  index: Int,
  count: Int,
  modifier: Modifier,
  onError: () -> Unit,
  onChoose: () -> Unit,
) {
  var menu by remember { mutableStateOf(false) }
  val links = LocalUriHandler.current
  val scope = rememberCoroutineScope()
  Box(modifier.onRightClick { menu = true }) {
    SegmentedListItem(
      row.chosen,
      onClick = onChoose,
      shapes = ListItemDefaults.segmentedShapes(index, count),
      modifier = Modifier.semantics { role = Role.RadioButton },
      leadingContent = { SourceTile(row.source) },
      supportingContent = { Badges(row, Modifier.clearAndSetSemantics {}) },
      onLongClick = { menu = true },
      onLongClickLabel = "More about ${row.source.baseName}",
      colors = ListItemDefaults.segmentedColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
    ) {
      Text(
        row.source.baseName,
        Modifier.clearAndSetSemantics { contentDescription = row.spoken },
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
      )
    }
    ActionMenu(
      menu,
      { menu = false },
      listOfNotNull(
        Choice("Open website", Res.drawable.language) {
          scope.launch { sources.website(row.source.id)?.let(links::open) }
        }
          .takeIf { row.website },
        Choice("See error", Res.drawable.error, onError).takeIf { row.error != null },
      ),
      listOfNotNull(Choice("Deselect", Res.drawable.deselect, sources::deselect).takeIf { row.chosen }),
    )
  }
}

/** Taken before the row sees it, or it would be chosen too. */
private fun Modifier.onRightClick(open: () -> Unit) =
  pointerInput(Unit) {
    awaitEachGesture {
      val event = awaitPointerEvent(PointerEventPass.Initial)
      if (event.type == PointerEventType.Press && event.buttons.isSecondaryPressed) {
        event.changes.forEach { it.consume() }
        open()
      }
    }
  }

@Composable
private fun Badges(row: SourceRow, modifier: Modifier) {
  FlowRow(modifier.padding(top = 4.dp), Arrangement.spacedBy(6.dp), Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
    Pill(row.language)
    Pill(row.status.label, row.status.tone)
    row.status.chapter?.let { Pill(it) }
    row.status.age?.let {
      Text("· $it", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelSmall)
    }
  }
}

@Composable
internal fun SourceTile(source: SourceItem, size: Dp = 40.dp) =
  Avatar(
    source.baseName,
    source.icon,
    size = size,
    shape = RoundedCornerShape(size * 0.3f),
    letters = source.initials,
    fill = shade(source.tint(isSystemInDarkTheme())) ?: MaterialTheme.colorScheme.primaryContainer,
    ink = MaterialTheme.colorScheme.onSurface,
  )

@Composable
internal fun Pill(text: String, tone: Tone = Tone.Neutral) {
  Badge(containerColor = tone.fill, contentColor = tone.ink) { Text(text, maxLines = 1) }
}

/** Material has no green, amber or blue of its own. */
internal val Tone.fill
  @Composable
  get() =
    when (this) {
      Tone.Neutral -> MaterialTheme.colorScheme.surfaceContainerHighest
      Tone.Good -> if (isSystemInDarkTheme()) Color(0xFF7BDB8F) else Color(0xFF1B7F3B)
      Tone.Info -> if (isSystemInDarkTheme()) Color(0xFF9CCAFF) else Color(0xFF0B61A4)
      Tone.Warning -> if (isSystemInDarkTheme()) Color(0xFFFFB86B) else Color(0xFF8A5100)
      Tone.Bad -> MaterialTheme.colorScheme.error
    }

private val Tone.ink
  @Composable
  get() =
    when (this) {
      Tone.Neutral -> MaterialTheme.colorScheme.onSurface
      Tone.Bad -> MaterialTheme.colorScheme.onError
      else -> if (isSystemInDarkTheme()) Color(0xFF10201A) else Color.White
    }
