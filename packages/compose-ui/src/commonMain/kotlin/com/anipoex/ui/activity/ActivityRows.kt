package com.anipoex.ui.activity

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.activity.ActivityMonitor
import com.anipoex.shared.activity.ActivityAction
import com.anipoex.shared.activity.ActivityRow
import com.anipoex.shared.sources.SourceStep
import com.anipoex.ui.library.Cover
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_upward
import com.anipoex.ui.resources.book_2
import com.anipoex.ui.resources.cancel
import com.anipoex.ui.resources.check_circle
import com.anipoex.ui.resources.delete
import com.anipoex.ui.resources.edit_note
import com.anipoex.ui.resources.error
import com.anipoex.ui.resources.hourglass
import com.anipoex.ui.resources.keyboard_arrow_down
import com.anipoex.ui.resources.keyboard_arrow_up
import com.anipoex.ui.resources.more_vert
import com.anipoex.ui.resources.pause
import com.anipoex.ui.resources.person
import com.anipoex.ui.resources.play_arrow
import com.anipoex.ui.resources.refresh
import com.anipoex.ui.resources.remove
import com.anipoex.ui.resources.schedule
import com.anipoex.ui.resources.search_off
import com.anipoex.ui.resources.stop
import com.anipoex.ui.resources.travel_explore
import com.anipoex.ui.resources.vertical_align_top
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.ActionMenu
import com.anipoex.ui.shell.Choice
import org.jetbrains.compose.resources.painterResource

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun segment(at: Int, of: Int): Shape = ListItemDefaults.segmentedShapes(at, of).shape

@Composable
internal fun rowColors() = ListItemDefaults.colors(containerColor = MaterialTheme.colorScheme.surfaceContainerHigh)

private val ActivityAction.icon
  get() =
    when (this) {
      ActivityAction.StopManga,
      ActivityAction.StopSource,
      ActivityAction.StopAll -> Res.drawable.stop
      ActivityAction.ScanNext -> Res.drawable.vertical_align_top
      ActivityAction.Remove,
      ActivityAction.Clear -> Res.drawable.remove
      ActivityAction.MoveUp -> Res.drawable.arrow_upward
      ActivityAction.Pause,
      ActivityAction.PauseAll -> Res.drawable.pause
      ActivityAction.Resume,
      ActivityAction.ResumeAll -> Res.drawable.play_arrow
      ActivityAction.RetrySource,
      ActivityAction.RetrySources,
      ActivityAction.Retry,
      ActivityAction.RetryFailed,
      ActivityAction.Send -> Res.drawable.refresh
      ActivityAction.Cancel,
      ActivityAction.CancelManga,
      ActivityAction.CancelAll -> Res.drawable.cancel
      ActivityAction.Discard -> Res.drawable.delete
      ActivityAction.SignIn -> Res.drawable.person
      ActivityAction.Choose -> Res.drawable.edit_note
    }

/** A tap shows what it has inside or, without any, opens its manga. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun Parent(
  row: ActivityRow,
  activity: ActivityMonitor,
  shape: Shape,
  onOpen: (manga: Int) -> Unit,
  onSync: () -> Unit,
  modifier: Modifier,
) {
  val manga = row.manga
  val open = row.open
  if (manga == null) {
    ListItem(
      headlineContent = { Text(row.title) },
      modifier.clip(shape).then(if (row.isSync) Modifier.clickable(role = Role.Button, onClick = onSync) else Modifier),
      supportingContent = { Line(row) },
      trailingContent = { Menu(row, activity) },
      colors = rowColors(),
    )
    return
  }
  SegmentedListItem(
    onClick = { if (open == null) onOpen(manga) else activity.toggle(row.id) },
    shapes = ListItemDefaults.segmentedShapes(0, 1).copy(shape = shape),
    modifier.semantics {
      role = Role.Button
      open?.let { stateDescription = if (it) "Expanded" else "Collapsed" }
    },
    colors = ListItemDefaults.segmentedColors(containerColor = MaterialTheme.colorScheme.surfaceContainerHigh),
    leadingContent = {
      Row(Modifier, Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
        row.place?.let { Text("$it", style = MaterialTheme.typography.labelLarge) }
        Cover(row.cover, null, Modifier.size(34.dp, 48.dp).clip(MaterialTheme.shapes.small))
      }
    },
    supportingContent =
      if (row.line.isEmpty() && row.progress == null) null
      else {
        {
          Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            if (open == false && row.marks.isNotEmpty()) Marks(row.marks)
            Line(row)
            row.progress?.let { Bar(it) }
          }
        }
      },
    trailingContent = {
      Row(verticalAlignment = Alignment.CenterVertically) {
        open?.let {
          Icon(painterResource(if (it) Res.drawable.keyboard_arrow_up else Res.drawable.keyboard_arrow_down), null)
        }
        Menu(
          row,
          activity,
          listOfNotNull(
            Choice("Open manga", Res.drawable.book_2) { onOpen(manga) },
            open?.let {
              val inside = if (row.marks.isEmpty()) "chapters" else "sources"
              if (it) Choice("Hide $inside", Res.drawable.keyboard_arrow_up) { activity.toggle(row.id) }
              else Choice("Show $inside", Res.drawable.keyboard_arrow_down) { activity.toggle(row.id) }
            },
          ),
        )
      }
    },
  ) {
    Text(row.title, maxLines = 1, overflow = TextOverflow.Ellipsis)
  }
}

/** A source of the manga above it, or a chapter. */
@Composable
internal fun Child(row: ActivityRow, activity: ActivityMonitor, shape: Shape, modifier: Modifier) {
  val mark = row.marks.singleOrNull()
  ListItem(
    headlineContent = { Text(row.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
    modifier.padding(start = 16.dp).clip(shape).semantics(mergeDescendants = row.actions.isEmpty()) {},
    supportingContent =
      if (row.line.isEmpty() && row.progress == null) null
      else {
        {
          Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            if (row.line.isNotEmpty()) Line(row)
            row.progress?.let { Bar(it) }
          }
        }
      },
    leadingContent = mark?.let { { Icon(painterResource(it.icon), null, tint = it.color()) } },
    trailingContent = { Menu(row, activity) },
    colors = ListItemDefaults.colors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
  )
}

@Composable
private fun Line(row: ActivityRow) {
  if (row.line.isEmpty()) return
  Text(row.line, color = MaterialTheme.colorScheme.run { if (row.problem) error else onSurfaceVariant })
}

@Composable
private fun Menu(row: ActivityRow, activity: ActivityMonitor, first: List<Choice> = emptyList()) {
  if (first.isEmpty() && row.actions.isEmpty()) return
  var open by remember(row.id) { mutableStateOf(false) }
  Box {
    Action(Res.drawable.more_vert, "Actions for ${row.title}") { open = true }
    val (last, rest) = row.actions.partition { it.destructive }
    fun choices(actions: List<ActivityAction>) = actions.map { Choice(it.label, it.icon) { activity.act(it, row.id) } }
    ActionMenu(open, { open = false }, first, choices(rest), choices(last))
  }
}

private val SourceStep.icon
  get() =
    when (this) {
      SourceStep.Waiting -> Res.drawable.schedule
      SourceStep.Scanning -> Res.drawable.travel_explore
      SourceStep.Found -> Res.drawable.check_circle
      SourceStep.NoMatch -> Res.drawable.search_off
      SourceStep.Error -> Res.drawable.error
      SourceStep.Skipped -> Res.drawable.hourglass
      SourceStep.Stopped -> Res.drawable.stop
    }

@Composable
private fun SourceStep.color() =
  MaterialTheme.colorScheme.run {
    when (this@color) {
      SourceStep.Found -> primary
      SourceStep.Error -> error
      SourceStep.Skipped -> tertiary
      SourceStep.Scanning -> secondary
      SourceStep.Waiting -> outlineVariant
      SourceStep.NoMatch,
      SourceStep.Stopped -> outline
    }
  }

/** How each source goes, at a glance; the line below says it in words. */
@Composable
private fun Marks(marks: List<SourceStep>) =
  Row(Modifier.fillMaxWidth().clearAndSetSemantics {}, Arrangement.spacedBy(2.dp)) {
    marks.sortedBy { it <= SourceStep.Scanning }.forEach {
      Box(Modifier.weight(1f).height(4.dp).background(it.color(), CircleShape))
    }
  }
