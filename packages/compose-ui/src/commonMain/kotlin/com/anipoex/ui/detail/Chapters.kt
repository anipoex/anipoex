package com.anipoex.ui.detail

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyItemScope
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.SplitButtonDefaults
import androidx.compose.material3.SplitButtonLayout
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.downloads.DownloadStatus
import com.anipoex.shared.downloads.Downloads
import com.anipoex.shared.downloads.DownloadsState
import com.anipoex.shared.reader.Reader
import com.anipoex.shared.reader.Resume
import com.anipoex.shared.sources.ChapterRow
import com.anipoex.shared.sources.Notice
import com.anipoex.shared.sources.Remedy
import com.anipoex.shared.sources.SeasonPart
import com.anipoex.shared.sources.SourceSwitch
import com.anipoex.shared.sources.Sources
import com.anipoex.shared.sources.SourcesState
import com.anipoex.shared.sources.Tone
import com.anipoex.shared.sources.isRead
import com.anipoex.ui.downloads.DownloadButton
import com.anipoex.ui.downloads.DownloadsMenu
import com.anipoex.ui.downloads.choices
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_drop_down
import com.anipoex.ui.resources.cancel
import com.anipoex.ui.resources.check
import com.anipoex.ui.resources.extension
import com.anipoex.ui.resources.keyboard_arrow_down
import com.anipoex.ui.resources.language
import com.anipoex.ui.resources.replay
import com.anipoex.ui.shell.ActionGroup
import com.anipoex.ui.shell.ActionMenu
import com.anipoex.ui.shell.Choice
import com.anipoex.ui.shell.Message
import com.anipoex.ui.shell.Titled
import com.anipoex.ui.shell.open
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.painterResource

/** What is downloaded of [manga], and what changes it. */
internal class DownloadList(val manga: Int, val state: DownloadsState, val model: Downloads)

/** Those of the chosen source, in its order; [total] is AniList's count, and [seasons] those shown open. */
internal fun LazyListScope.chapters(
  state: SourcesState,
  total: Int?,
  sources: Sources,
  reader: Reader,
  resume: Resume?,
  downloads: DownloadList,
  seasons: Set<SeasonPart>,
  onSeason: (SeasonPart) -> Unit,
  onOffset: (String) -> Unit,
  onChoose: () -> Unit,
) {
  item("source", "source") {
    Row(Modifier.fillMaxWidth().padding(bottom = 4.dp), Arrangement.spacedBy(16.dp), Alignment.CenterVertically) {
      Text(
        state.counted(total),
        Modifier.weight(1f),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        style = MaterialTheme.typography.labelLarge,
      )
      Row(verticalAlignment = Alignment.CenterVertically) {
        if (state.chosen != null) DownloadsMenu(downloads.manga, downloads.state, downloads.model)
        SourceButton(state, sources, onOffset, onChoose)
      }
    }
  }
  if (state.next.isNotEmpty()) {
    season("Next season", SeasonPart.Next, state.next, SeasonPart.Next in seasons, reader, downloads, onSeason)
    item("chapters-apart", "apart") { Spacer(Modifier.height(APART)) }
  }
  itemsIndexed(state.chapters, { _, it -> "chapter-${it.id}" }, { _, _ -> "chapter" }) { index, it ->
    Chapter(it, isRead(state.progress, it.number), index, state.chapters.size, reader, downloads, resume)
  }
  if (state.earlier.isNotEmpty()) {
    if (state.chapters.isNotEmpty()) item("chapters-before", "apart") { Spacer(Modifier.height(APART)) }
    season(
      "Earlier seasons",
      SeasonPart.Earlier,
      state.earlier,
      SeasonPart.Earlier in seasons,
      reader,
      downloads,
      onSeason,
    )
  }
  state.notice?.let { item("chapters-notice", "notice") { Said(it, state, sources, onChoose) } }
  if (state.loading) item("chapters-loading", "loading") { Loading() }
}

private val APART = 8.dp

/** Another season's on the same page, under a header that opens them. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
private fun LazyListScope.season(
  title: String,
  part: SeasonPart,
  chapters: List<ChapterRow>,
  open: Boolean,
  reader: Reader,
  downloads: DownloadList,
  onToggle: (SeasonPart) -> Unit,
) {
  val count = if (open) chapters.size + 1 else 1
  item("season-$part", "season") {
    val turn by animateFloatAsState(if (open) 180f else 0f)
    SegmentedListItem(
      onClick = { onToggle(part) },
      shapes = ListItemDefaults.segmentedShapes(0, count),
      modifier =
        Modifier.animateItem().semantics {
          role = Role.Button
          heading()
          stateDescription = if (open) "Expanded" else "Collapsed"
        },
      trailingContent = { Icon(painterResource(Res.drawable.keyboard_arrow_down), null, Modifier.rotate(turn)) },
      colors = ListItemDefaults.segmentedColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
    ) {
      Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title)
        Pill("${chapters.size}")
      }
    }
  }
  if (open)
    itemsIndexed(chapters, { _, it -> "chapter-${it.id}" }, { _, _ -> "chapter" }) { index, it ->
      Chapter(it, read = part == SeasonPart.Earlier, index + 1, count, reader, downloads)
    }
}

@Composable
private fun Said(notice: Notice, state: SourcesState, sources: Sources, onChoose: () -> Unit) {
  val remedy = notice.remedy
  val whole = Modifier.fillMaxWidth().padding(vertical = 24.dp)
  if (remedy == null) return Message(notice.title, notice.description, modifier = whole)
  val act: () -> Unit = { if (remedy == Remedy.Retry) sources.refresh() else onChoose() }
  val search =
    notice.search?.let { label ->
      label to {
        sources.searchTitles(listOfNotNull(state.chosen?.id))
        onChoose()
      }
    }
  val actions = listOfNotNull(search, remedy.label to act).toTypedArray()
  Message(notice.title, notice.description, *actions, modifier = whole)
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun LazyItemScope.Loading() {
  // As tall as the page: a shorter one would scroll back when the tab changes.
  Box(Modifier.fillParentMaxHeight().fillMaxWidth().padding(GUTTER), Alignment.TopCenter) { LoadingIndicator() }
}

/** A tap opens it; a long press or a right click, its menu. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun LazyItemScope.Chapter(
  chapter: ChapterRow,
  read: Boolean,
  index: Int,
  count: Int,
  reader: Reader,
  downloads: DownloadList,
  resume: Resume? = null,
) {
  val dim = if (read) Modifier.alpha(0.64f) else Modifier
  val page = resume?.page?.takeIf { resume.reading == chapter.id }
  val about = listOfNotNull(chapter.date.ifEmpty { null }, page).joinToString(" · ")
  var menu by remember { mutableStateOf(false) }
  val onMenu = { menu = true }
  val mark = downloads.state.mark(chapter.id)
  Box(Modifier.animateItem().onRightClick(onMenu)) {
    SegmentedListItem(
      onClick = { reader.open(chapter.id) },
      shapes = ListItemDefaults.segmentedShapes(index, count),
      modifier = Modifier.semantics { role = Role.Button },
      onLongClick = onMenu,
      onLongClickLabel = "Show actions",
      // An empty slot still takes a line and lifts the title off centre.
      supportingContent = if (about.isEmpty()) null else ({ Text(about, dim) }),
      trailingContent = {
        Row(verticalAlignment = Alignment.CenterVertically) {
          if (resume?.chapter?.id == chapter.id) Pill("Next", Tone.Good)
          val stored = mark.status == DownloadStatus.Here || mark.status == DownloadStatus.Cloud
          DownloadButton(chapter, mark, downloads.model, onMenu.takeIf { stored || page != null })
        }
      },
      colors = ListItemDefaults.segmentedColors(containerColor = MaterialTheme.colorScheme.surfaceContainerHigh),
    ) {
      Row(dim, Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
        val tint = MaterialTheme.colorScheme.primary
        if (read) Icon(painterResource(Res.drawable.check), "Read", Modifier.size(16.dp), tint)
        Text(chapter.title, maxLines = 1, overflow = TextOverflow.Ellipsis)
      }
    }
    val clear = Choice("Clear page progress", Res.drawable.cancel) { reader.clearPage() }
    val own = downloads.model.choices(mark.status.actions, chapter.id)
    ActionMenu(
      menu,
      { menu = false },
      if (page == null) emptyList() else listOf(clear),
      mark.problem?.let { Titled(it, own) } ?: own,
      downloads.model.choices(mark.status.more),
    )
  }
}

/** Its name opens every source; the arrow, a menu to change in one step. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun SourceButton(state: SourcesState, sources: Sources, onOffset: (String) -> Unit, onChoose: () -> Unit) {
  var open by remember { mutableStateOf(false) }
  SplitButtonLayout(
    leadingButton = {
      SplitButtonDefaults.TonalLeadingButton(onChoose) {
        Text(state.chosen?.name ?: "Source", maxLines = 1, overflow = TextOverflow.Ellipsis)
      }
    },
    trailingButton = {
      Box {
        SplitButtonDefaults.TonalTrailingButton(
          open,
          { open = it },
          Modifier.semantics { contentDescription = state.switchLabel },
        ) {
          Box {
            Icon(
              painterResource(Res.drawable.arrow_drop_down),
              null,
              Modifier.size(SplitButtonDefaults.TrailingIconSize).rotate(if (open) 180f else 0f),
            )
            if (state.ahead > 0) Box(Modifier.align(Alignment.TopEnd).size(6.dp).background(Tone.Good.fill, CircleShape))
          }
        }
        SourceMenu(open, state, sources, onOffset, onChoose) { open = false }
      }
    },
  )
}

@Composable
private fun SourceMenu(
  open: Boolean,
  state: SourcesState,
  sources: Sources,
  onOffset: (String) -> Unit,
  onChoose: () -> Unit,
  onClose: () -> Unit,
) {
  val links = LocalUriHandler.current
  val scope = rememberCoroutineScope()
  val chosen = state.sources.find { it.chosen }
  DropdownMenuPopup(open, onClose) {
    val groups = if (chosen == null) 2 else 3
    if (chosen != null)
      ActionGroup(
        listOfNotNull(
          Choice("Refresh", Res.drawable.replay) { sources.refresh() },
          Choice("Open website", Res.drawable.language) {
            scope.launch { sources.website(chosen.source.id)?.let(links::open) }
          }
            .takeIf { chosen.website },
          offset(chosen, onOffset),
        ),
        onClose,
        0,
        groups,
      )
    DropdownMenuGroup(MenuDefaults.groupShape(groups - 2, groups)) {
      MenuDefaults.DropdownMenuGroupLabel { Text("Switch to") }
      if (state.switches.isEmpty())
        DropdownMenuItem(
          onClick = {},
          text = { Text(if (chosen == null) "No source matched" else "No other source matched") },
          shape = MenuDefaults.itemShape(0, 1).shape,
          enabled = false,
        )
      state.switches.forEachIndexed { index, it ->
        DropdownMenuItem(
          onClick = {
            onClose()
            sources.switchTo(it.source.id)
          },
          text = { Text(it.source.name, maxLines = 1, overflow = TextOverflow.Ellipsis) },
          shape = MenuDefaults.itemShape(index, state.switches.size).shape,
          leadingIcon = { SourceTile(it.source, 24.dp) },
          trailingContent = { Reach(it) },
        )
      }
    }
    ActionGroup(listOf(Choice("More sources…", Res.drawable.extension, pick = onChoose)), onClose, groups - 1, groups)
  }
}

@Composable
private fun Reach(switch: SourceSwitch) {
  Row(Modifier.semantics(mergeDescendants = true) { contentDescription = switch.spoken }, Arrangement.spacedBy(6.dp)) {
    Pill(switch.chapter)
    if (switch.unread > 0) Pill("+${switch.unread}", if (switch.ahead > 0) Tone.Good else Tone.Neutral)
  }
}
