package com.anipoex.ui.detail

import androidx.compose.foundation.Image
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.FlowRowScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyItemScope
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ContainedLoadingIndicator
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.IconToggleButton
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.RichTooltip
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.SelectableDropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TooltipAnchorPosition
import androidx.compose.material3.TooltipBox
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.rememberTooltipState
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
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.anipoex.shared.sources.ExcludedRow
import com.anipoex.shared.sources.Rail
import com.anipoex.shared.sources.Reason
import com.anipoex.shared.sources.SeasonStart
import com.anipoex.shared.sources.SourceItem
import com.anipoex.shared.sources.SourceRow
import com.anipoex.shared.sources.Sources
import com.anipoex.shared.sources.SourcesState
import com.anipoex.shared.sources.TitleQuery
import com.anipoex.shared.sources.Tone
import com.anipoex.shared.sources.resettingExclusions
import com.anipoex.ui.community.Avatar
import com.anipoex.ui.downloads.DownloadsBadge
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.library.WavyProgress
import com.anipoex.ui.library.shade
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.check
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.cloudflare
import com.anipoex.ui.resources.deselect
import com.anipoex.ui.resources.error
import com.anipoex.ui.resources.find_in_page
import com.anipoex.ui.resources.hourglass
import com.anipoex.ui.resources.info
import com.anipoex.ui.resources.language
import com.anipoex.ui.resources.more_vert
import com.anipoex.ui.resources.numbers
import com.anipoex.ui.resources.refresh
import com.anipoex.ui.resources.search_off
import com.anipoex.ui.resources.swap_horiz
import com.anipoex.ui.resources.undo
import com.anipoex.ui.resources.visibility_off
import com.anipoex.ui.resources.warning
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.ActionMenu
import com.anipoex.ui.shell.AdaptiveSheet
import com.anipoex.ui.shell.Ask
import com.anipoex.ui.shell.Choice
import com.anipoex.ui.shell.Message
import com.anipoex.ui.shell.Messages
import com.anipoex.ui.shell.SearchField
import com.anipoex.ui.shell.open
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.painterResource

/** Every source, the best to read from first; a tap chooses it and closes. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun SourcesSheet(
  sources: Sources,
  /** How many chapters are downloaded from each. */
  stored: Map<String, Int>,
  messages: Messages,
  onOffset: (String) -> Unit,
  onDismiss: () -> Unit,
) {
  val state by sources.state.collectAsState()
  val search = rememberTextFieldState()
  val focus = remember { FocusRequester() }
  var failed by remember { mutableStateOf<Failure?>(null) }
  LaunchedEffect(sources) { sources.loadIcons() }

  AdaptiveSheet(onDismiss) { close ->
    Box {
      Column {
        val count = state.sources.size + state.excluded.size
        SheetTitle("Sources ($count)", state.reading) {
          if (count > 0) TitlesMenu(state, sources)
          if (state.scan != null) Box(Modifier.size(48.dp), Alignment.Center) { LoadingIndicator(Modifier.size(32.dp)) }
          else if (count > 0) Action(Res.drawable.refresh, "Scan all sources") { sources.scan() }
          Action(Res.drawable.close, "Close", close)
        }
        state.scan?.let {
          WavyProgress(it.done.toFloat() / it.total, Modifier.padding(start = GUTTER, end = GUTTER, bottom = 12.dp))
        }
        state.seasonStart?.let { SeasonLine(it) }
        val shown = state.find(search.text.toString())
        val title = state.title
        if (count > 0)
          Box(Modifier.padding(horizontal = GUTTER - 8.dp)) {
            if (title == null) SearchField(search, "Search sources", true, focus) {} else TitleField(title, sources)
          }
        if (shown.sources.isEmpty() && shown.excluded.isEmpty()) {
          Message(
            if (count == 0) "No sources installed" else "No sources found",
            if (count == 0) "Install an extension from the Extensions tab." else "No source has that name.",
            modifier = Modifier.fillMaxWidth().padding(vertical = 24.dp),
          )
        } else
          LazyColumn(
            Modifier.selectableGroup(),
            contentPadding = PaddingValues(GUTTER, 8.dp, GUTTER, GUTTER),
            verticalArrangement = Arrangement.spacedBy(ListItemDefaults.SegmentedGap),
          ) {
            item("available", "header") { SectionTitle("Available", shown.sources.size) }
            if (shown.sources.isEmpty())
              item("none", "none") {
                Text(
                  "No sources",
                  Modifier.padding(vertical = 8.dp),
                  color = MaterialTheme.colorScheme.onSurfaceVariant,
                  style = MaterialTheme.typography.bodyMedium,
                )
              }
            pieces(
              shown.sources,
              sources,
              "",
              { it.source },
              { it.rail },
              { it.scanning },
              { it.chosen },
            ) { it, index, of ->
              val here = stored[it.source.id] ?: 0
              SourceLine(it, here, sources, index, of, Modifier.animateItem(), { failed = it }, onOffset) {
                sources.choose(it.source.id)
                close()
              }
            }
            if (shown.excluded.isNotEmpty())
              item("excluded", "header") {
                SectionTitle("Excluded", shown.excluded.size) { ExcludedMenu(state, sources) }
              }
            // Its own key: one that changes section is another row.
            pieces(shown.excluded, sources, "excluded-", { it.source }, { it.rail }, { it.scanning }) { it, index, of ->
              ExcludedLine(it, sources, index, of, Modifier.animateItem()) { failed = it }
            }
          }
      }
      messages.Sheet(Modifier.align(Alignment.BottomCenter))
    }
  }
  failed?.let {
    AlertDialog(
      onDismissRequest = { failed = null },
      dismissButton = { TextButton({ failed = null }) { Text("Close") } },
      confirmButton = {
        TextButton({
          failed = null
          it.again()
        }) {
          Text(it.action)
        }
      },
      title = { Text("Couldn't read ${it.source.name}") },
      text = { Text(it.error) },
    )
  }
}

/** The rows of a section, each followed by what it found: together they are one group. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
private fun <T> LazyListScope.pieces(
  rows: List<T>,
  sources: Sources,
  key: String,
  source: (T) -> SourceItem,
  rail: (T) -> Rail?,
  scanning: (T) -> Boolean,
  chosen: (T) -> Boolean = { false },
  line: @Composable LazyItemScope.(T, index: Int, of: Int) -> Unit,
) {
  val of = rows.size + rows.count { rail(it) != null }
  var next = 0
  for (row in rows) {
    val index = next++
    val item = source(row)
    item(key + item.id, "source") { line(row, index, of) }
    val found = rail(row) ?: continue
    val below = next++
    item("${key}rail-${item.id}", "rail") {
      val colors = MaterialTheme.colorScheme
      val shape = ListItemDefaults.segmentedShapes(below, of).shape
      val color = if (chosen(row)) colors.secondaryContainer else colors.surfaceContainer
      TitleRail(item, found, scanning(row), sources, shape, color, Modifier.animateItem())
    }
  }
}

/** Searches a title in many sources, for the user to choose the manga's page. */
@Composable
private fun TitlesMenu(state: SourcesState, sources: Sources) {
  var open by remember { mutableStateOf(false) }
  val colors = IconButtonDefaults.iconToggleButtonColors(checkedContentColor = MaterialTheme.colorScheme.primary)
  Box {
    IconToggleButton(state.title != null, { open = true }, colors = colors) {
      Icon(painterResource(Res.drawable.find_in_page), "Search titles")
    }
    ActionMenu(
      open,
      { open = false },
      state.presets.map { Choice(it.label, Res.drawable.find_in_page) { sources.searchTitles(it.sources) } },
      listOfNotNull(state.stopSearching?.let { Choice(it, Res.drawable.search_off) { sources.stopTitles() } }),
    )
  }
}

/** The title being searched: another one is typed, or chosen from those of the manga. */
@Composable
private fun TitleField(title: TitleQuery, sources: Sources) {
  val field = rememberTextFieldState(title.text)
  LaunchedEffect(title.text) { field.setTextAndPlaceCursorAtEnd(title.text) }
  var open by remember { mutableStateOf(false) }
  Row(verticalAlignment = Alignment.CenterVertically) {
    Box(Modifier.weight(1f)) {
      SearchField(field, "Title to search", true, remember { FocusRequester() }, sources::searchTitle, title.text) {}
    }
    Box {
      Action(Res.drawable.swap_horiz, "AniList titles") { open = true }
      DropdownMenuPopup(open, { open = false }) {
        DropdownMenuGroup(MenuDefaults.groupShapes()) {
          title.choices.forEachIndexed { index, it ->
            SelectableDropdownMenuItem(
              selected = field.text.toString() == it,
              onClick = {
                open = false
                field.setTextAndPlaceCursorAtEnd(it)
                sources.searchTitle(it)
              },
              text = { Text(it) },
              shapes = MenuDefaults.itemShape(index, title.choices.size),
              selectedLeadingIcon = { Icon(painterResource(Res.drawable.check), null) },
            )
          }
        }
      }
    }
  }
}

internal fun offset(row: SourceRow, onOffset: (String) -> Unit) =
  Choice("Chapter offset…", Res.drawable.numbers) { onOffset(row.source.id) }.takeIf { row.offsetEditable }

/** Where this season starts in the chosen source; a tap says why. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SeasonLine(start: SeasonStart) {
  val tooltip = rememberTooltipState(isPersistent = true)
  val scope = rememberCoroutineScope()
  TooltipBox(
    TooltipDefaults.rememberTooltipPositionProvider(TooltipAnchorPosition.Below),
    { RichTooltip { Text("${start.text}\n\n${start.note}") } },
    tooltip,
    Modifier.padding(start = GUTTER - 12.dp, end = GUTTER, bottom = 4.dp),
    enableUserInput = false,
  ) {
    val colors = ButtonDefaults.textButtonColors(contentColor = Tone.Warning.fill)
    TextButton({ scope.launch { tooltip.show() } }, colors = colors, contentPadding = PaddingValues(12.dp, 8.dp)) {
      Icon(painterResource(Res.drawable.info), null, Modifier.size(18.dp))
      Text(start.line, Modifier.padding(start = 6.dp), style = MaterialTheme.typography.bodyMedium)
    }
  }
}

private fun searching(source: SourceItem, rail: Rail?, sources: Sources) =
  if (rail == null)
    Choice("Search on ${source.baseName}", Res.drawable.find_in_page) { sources.searchTitles(listOf(source.id)) }
  else Choice("Stop searching ${source.baseName}", Res.drawable.search_off) { sources.stopTitles(source.id) }

/** What a source said, and the way to ask it again. */
private class Failure(val source: SourceItem, val error: String, val action: String, val again: () -> Unit)

@Composable
private fun SectionTitle(title: String, count: Int, actions: @Composable () -> Unit = {}) {
  Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
    Text(
      "$title ($count)",
      Modifier.weight(1f).semantics { heading() },
      color = MaterialTheme.colorScheme.primary,
      style = MaterialTheme.typography.titleSmall,
    )
    actions()
  }
}

@Composable
private fun ExcludedMenu(state: SourcesState, sources: Sources) {
  var open by remember { mutableStateOf(false) }
  var resetting by remember { mutableStateOf(false) }
  val idle = state.excluded.filter { it.rail == null }.map { it.source.id }
  Box {
    Action(Res.drawable.more_vert, "Excluded sources actions") { open = true }
    ActionMenu(
      open,
      { open = false },
      listOf(
        if (idle.isEmpty())
          Choice("Stop searching", Res.drawable.search_off) {
            state.excluded.forEach { sources.stopTitles(it.source.id) }
          }
        else Choice("Search titles", Res.drawable.find_in_page) { sources.searchTitles(idle) }
      ),
      listOfNotNull(
        Choice("Retry auto-excluded", Res.drawable.refresh, !state.busy) { sources.retryExcluded() }
          .takeIf { state.excluded.any { !it.byHand } }
      ),
      listOf(Choice("Reset all", Res.drawable.undo, !state.busy) { resetting = true }),
    )
  }
  if (resetting)
    Ask(resettingExclusions(), { resetting = false }) {
      resetting = false
      sources.resetExcluded()
    }
}

/** A long press or a right click opens its menu. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun SourceLine(
  row: SourceRow,
  stored: Int,
  sources: Sources,
  index: Int,
  count: Int,
  modifier: Modifier,
  onError: (Failure) -> Unit,
  onOffset: (String) -> Unit,
  onChoose: () -> Unit,
) {
  val shapes = ListItemDefaults.segmentedShapes(index, count)
  var menu by remember { mutableStateOf(false) }
  var excluding by remember { mutableStateOf(false) }
  val id = row.source.id
  Box(modifier.onRightClick { menu = true }) {
    SegmentedListItem(
      row.chosen,
      onClick = onChoose,
      // Joined to what it found below, even while chosen.
      shapes = if (row.rail == null) shapes else shapes.copy(selectedShape = shapes.shape),
      modifier = Modifier.semantics { role = Role.RadioButton },
      leadingContent = { SourceTile(row.source, scanning = row.scanning) },
      supportingContent = {
        Badges {
          Pill(row.language)
          if (row.challenged) Image(painterResource(Res.drawable.cloudflare), null)
          Pill(row.status.label, row.status.tone)
          row.status.chapter?.let { Pill(it) }
          DownloadsBadge(stored)
          listOfNotNull(row.status.age?.compact, row.earlier).forEach {
            Text(
              "· $it",
              color = MaterialTheme.colorScheme.onSurfaceVariant,
              style = MaterialTheme.typography.labelSmall,
            )
          }
        }
      },
      onLongClick = { menu = true },
      onLongClickLabel = "More about ${row.source.baseName}",
      colors = ListItemDefaults.segmentedColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
    ) {
      SourceName(row.source, if (stored == 0) row.spoken else "${row.spoken}, $stored downloaded")
    }
    ActionMenu(
      menu,
      { menu = false },
      listOfNotNull(
        if (row.scanning) Choice("Stop scanning", Res.drawable.close) { sources.stop(id) }
        else Choice("Rescan", Res.drawable.refresh) { sources.rescan(id) },
        searching(row.source, row.rail, sources),
        website(row.source, row.website, sources),
        row.error?.let {
          Choice("See error", Res.drawable.error) {
            onError(Failure(row.source, it, "Rescan") { sources.rescan(id) })
          }
        },
        offset(row, onOffset),
      ),
      listOfNotNull(
        Choice("Deselect", Res.drawable.deselect, pick = sources::deselect).takeIf { row.chosen },
        Choice("Exclude…", Res.drawable.visibility_off) { excluding = true },
      ),
    )
    ActionMenu(
      excluding,
      { excluding = false },
      row.reasons.map { Choice(it.menu, it.icon) { sources.exclude(id, it) } },
    )
  }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun ExcludedLine(
  row: ExcludedRow,
  sources: Sources,
  index: Int,
  count: Int,
  modifier: Modifier,
  onError: (Failure) -> Unit,
) {
  var menu by remember { mutableStateOf(false) }
  val include: () -> Unit = { sources.include(row.source.id) }
  Box(modifier.onRightClick { menu = true }) {
    SegmentedListItem(
      onClick = { menu = true },
      shapes = ListItemDefaults.segmentedShapes(index, count),
      modifier = Modifier.semantics { role = Role.Button },
      leadingContent = { SourceTile(row.source, scanning = row.scanning) },
      supportingContent = {
        Badges {
          Pill(row.language)
          if (row.scanning) Pill(row.scanningLabel)
          else {
            Pill(row.reason.badge, row.reason.tone)
            Pill(row.by)
          }
        }
      },
      trailingContent = if (row.scanning) null else ({ IncludeButton(row.source, include) }),
      onLongClick = { menu = true },
      colors = ListItemDefaults.segmentedColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
    ) {
      SourceName(row.source, row.spoken)
    }
    ActionMenu(
      menu,
      { menu = false },
      listOfNotNull(
        if (row.scanning) Choice("Stop scanning", Res.drawable.close) { sources.stop(row.source.id) }
        else Choice("Include", Res.drawable.undo, pick = include),
        searching(row.source, row.rail, sources),
        website(row.source, row.website, sources),
        row.error?.let {
          Choice("See error", Res.drawable.error) { onError(Failure(row.source, it, "Include", include)) }
        },
      ),
    )
  }
}

/** Named for the screen reader, which meets one per source. */
@Composable
private fun IncludeButton(source: SourceItem, onClick: () -> Unit) =
  TextButton(onClick) { Text("Include", Modifier.semantics { contentDescription = "Include ${source.name}" }) }

private val Reason.icon
  get() =
    when (this) {
      Reason.Behind -> Res.drawable.hourglass
      Reason.Numbers -> Res.drawable.warning
      Reason.NoMatch -> Res.drawable.search_off
      Reason.Error -> Res.drawable.error
      Reason.Other -> Res.drawable.visibility_off
    }

@Composable
private fun website(source: SourceItem, exists: Boolean, sources: Sources): Choice? {
  val links = LocalUriHandler.current
  val scope = rememberCoroutineScope()
  return Choice("Open website", Res.drawable.language) {
      scope.launch { sources.website(source.id)?.let(links::open) }
    }
    .takeIf { exists }
}

@Composable
private fun SourceName(source: SourceItem, spoken: String) =
  Text(
    source.baseName,
    Modifier.clearAndSetSemantics { contentDescription = spoken },
    maxLines = 1,
    overflow = TextOverflow.Ellipsis,
  )

/** Taken before the row sees it, or it would be chosen too. */
internal fun Modifier.onRightClick(open: () -> Unit) =
  pointerInput(Unit) {
    awaitEachGesture {
      val event = awaitPointerEvent(PointerEventPass.Initial)
      if (event.type == PointerEventType.Press && event.buttons.isSecondaryPressed) {
        event.changes.forEach { it.consume() }
        open()
      }
    }
  }

/** The row's name says them. */
@Composable
private fun Badges(content: @Composable FlowRowScope.() -> Unit) =
  FlowRow(
    Modifier.clearAndSetSemantics {}.padding(top = 4.dp),
    Arrangement.spacedBy(6.dp),
    Arrangement.spacedBy(4.dp),
    Alignment.CenterVertically,
    content = content,
  )

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun SourceTile(source: SourceItem, size: Dp = 40.dp, scanning: Boolean = false) =
  Box(contentAlignment = Alignment.Center) {
    Avatar(
      source.baseName,
      source.icon,
      size = size,
      shape = RoundedCornerShape(size * 0.3f),
      letters = source.initials,
      fill = shade(source.tint(isSystemInDarkTheme())) ?: MaterialTheme.colorScheme.primaryContainer,
      ink = MaterialTheme.colorScheme.onSurface,
    )
    if (scanning) ContainedLoadingIndicator(Modifier.size(size * 0.8f))
  }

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

internal val Tone.ink
  @Composable
  get() =
    when (this) {
      Tone.Neutral -> MaterialTheme.colorScheme.onSurface
      Tone.Bad -> MaterialTheme.colorScheme.onError
      else -> if (isSystemInDarkTheme()) Color(0xFF10201A) else Color.White
    }
