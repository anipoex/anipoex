package com.anipoex.ui.activity

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.anipoex.shared.activity.ActivityAction
import com.anipoex.shared.activity.ActivityEmpty
import com.anipoex.shared.activity.ActivityFilter
import com.anipoex.shared.activity.ActivityGroup
import com.anipoex.shared.activity.ActivityMonitor
import com.anipoex.shared.activity.ActivityState
import com.anipoex.shared.activity.ActivityStatus
import com.anipoex.shared.activity.StatusKind
import com.anipoex.shared.trackers.Tracker
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.cloud_off
import com.anipoex.ui.resources.pause
import com.anipoex.ui.resources.send
import com.anipoex.ui.resources.stop
import com.anipoex.ui.resources.travel_explore
import com.anipoex.ui.settings.PageFrame
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.Ask
import com.anipoex.ui.shell.Message
import com.anipoex.ui.shell.PickChip
import com.anipoex.ui.trackers.SignInSheet
import org.jetbrains.compose.resources.painterResource

/** All that runs or waits: scans, downloads, changes and syncs. */
@Composable
internal fun ActivityPage(
  monitor: ActivityMonitor,
  tracker: Tracker,
  onScan: () -> Unit,
  onOpen: (manga: Int) -> Unit,
  onChoose: (manga: Int) -> Unit,
  onSync: () -> Unit,
  onBack: () -> Unit,
) {
  val state by monitor.state.collectAsState()
  var signingIn by remember { mutableStateOf(false) }
  val choose by rememberUpdatedState(onChoose)
  val activity =
    remember(monitor) {
      object : ActivityMonitor by monitor {
        override fun act(action: ActivityAction, row: String?) {
          when (action) {
            ActivityAction.SignIn -> signingIn = true
            ActivityAction.Choose -> row?.substringAfterLast('/')?.toIntOrNull()?.let(choose)
            else -> monitor.act(action, row)
          }
        }
      }
    }
  if (signingIn) SignInSheet(tracker) { signingIn = false }
  val asked by activity.asking.collectAsState()
  asked?.let { Ask(it, { activity.answer(false) }) { activity.answer(true) } }
  PageFrame(
    "Activity",
    onBack,
    GUTTER,
    actions = {
      if (state.scanning)
        Action(Res.drawable.stop, ActivityAction.StopAll.label) { activity.act(ActivityAction.StopAll) }
    },
    instead =
      if (state.empty != ActivityEmpty.All) null
      else {
        {
          Message(
            "All caught up",
            "Scans, downloads and changes waiting to be sent show up here.",
            "Scan Reading" to onScan,
          )
        }
      },
  ) {
    item("filters") { Filters(state, activity::filter) }
    state.status?.let { item("status") { Status(it, activity, Modifier.animateItem()) } }
    state.groups.forEach { group(it, activity, onOpen, onSync) }
    if (state.empty == ActivityEmpty.Filter)
      item("empty") {
        val place = Modifier.fillMaxWidth().padding(top = 48.dp)
        Message("Nothing here", "Nothing under this filter runs or waits.", modifier = place)
      }
  }
}

@Composable
private fun Filters(state: ActivityState, onFilter: (ActivityFilter) -> Unit) =
  Row(
    Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(bottom = 8.dp),
    Arrangement.spacedBy(8.dp),
  ) {
    ActivityFilter.entries.forEach {
      val count = state.counts[it] ?: 0
      PickChip(if (count == 0) it.title else "${it.title} · $count", it == state.filter) { onFilter(it) }
    }
  }

private val StatusKind.icon
  get() =
    when (this) {
      StatusKind.Offline -> Res.drawable.cloud_off
      StatusKind.Sending -> Res.drawable.send
      StatusKind.Paused -> Res.drawable.pause
      StatusKind.Reading,
      StatusKind.Scans -> Res.drawable.travel_explore
    }

@Composable
private fun Status(status: ActivityStatus, activity: ActivityMonitor, modifier: Modifier) {
  val rows = 1 + status.figures.size
  Column(modifier, Arrangement.spacedBy(ListItemDefaults.SegmentedGap)) {
    ListItem(
      headlineContent = { Text(status.title) },
      Modifier.clip(segment(0, rows)),
      supportingContent = {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
          Text(status.line, Modifier.semantics { if (status.progress == null) liveRegion = LiveRegionMode.Polite })
          status.started?.let { Text(it) }
          status.progress?.let { Bar(it) }
        }
      },
      leadingContent = { Icon(painterResource(status.kind.icon), null) },
      trailingContent = status.action?.let { { TextButton({ activity.act(it) }) { Text(it.short) } } },
      colors = rowColors(),
    )
    status.figures.forEachIndexed { index, it ->
      ListItem(
        headlineContent = { Text(it.label) },
        Modifier.clip(segment(index + 1, rows)).semantics(mergeDescendants = true) {},
        trailingContent = { Text("${it.count}", style = MaterialTheme.typography.titleMedium) },
        colors = rowColors(),
      )
    }
  }
}

@Composable
internal fun Bar(progress: Double) =
  LinearProgressIndicator({ progress.toFloat() }, Modifier.fillMaxWidth(), drawStopIndicator = {})

private fun LazyListScope.group(
  group: ActivityGroup,
  activity: ActivityMonitor,
  onOpen: (Int) -> Unit,
  onSync: () -> Unit,
) {
  item("title/${group.section}", "title") { Title(group, activity, Modifier.animateItem()) }
  itemsIndexed(group.rows, { _, it -> it.id }, { _, it -> if (it.child) "child" else "row" }) { index, it ->
    val shape = segment(index, group.rows.size)
    val place = Modifier.animateItem().padding(bottom = ListItemDefaults.SegmentedGap)
    if (it.child) Child(it, activity, shape, place) else Parent(it, activity, shape, onOpen, onSync, place)
  }
}

@Composable
private fun Title(group: ActivityGroup, activity: ActivityMonitor, modifier: Modifier) =
  Column(modifier.padding(start = 4.dp, top = 16.dp, bottom = 8.dp)) {
    Row(verticalAlignment = Alignment.CenterVertically) {
      Text(
        group.title,
        Modifier.weight(1f).semantics { heading() },
        color = MaterialTheme.colorScheme.primary,
        style = MaterialTheme.typography.titleSmall,
      )
      group.actions.forEach { TextButton({ activity.act(it) }) { Text(it.short) } }
    }
    group.section.note?.let {
      Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
    }
  }
