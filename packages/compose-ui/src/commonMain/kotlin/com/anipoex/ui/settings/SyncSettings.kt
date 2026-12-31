package com.anipoex.ui.settings

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Badge
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RichTooltip
import androidx.compose.material3.Text
import androidx.compose.material3.TooltipAnchorPosition
import androidx.compose.material3.TooltipBox
import androidx.compose.material3.TooltipDefaults
import androidx.compose.material3.rememberTooltipState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.anipoex.shared.sync.DeviceKind
import com.anipoex.shared.sync.SYNC_HELP
import com.anipoex.shared.sync.SYNC_MINUTES_NOTE
import com.anipoex.shared.sync.SYNC_NOTE
import com.anipoex.shared.sync.Sync
import com.anipoex.shared.sync.SyncAccount
import com.anipoex.shared.sync.SyncFolder
import com.anipoex.shared.sync.SyncState
import com.anipoex.shared.sync.SyncedDevice
import com.anipoex.shared.sync.disconnecting
import com.anipoex.shared.sync.forgetting
import com.anipoex.shared.sync.stoppingFolder
import com.anipoex.shared.sync.syncMinutes
import com.anipoex.shared.sync.syncMinutesLabel
import com.anipoex.ui.community.Avatar
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.cloud_off
import com.anipoex.ui.resources.computer
import com.anipoex.ui.resources.delete
import com.anipoex.ui.resources.devices
import com.anipoex.ui.resources.folder
import com.anipoex.ui.resources.info
import com.anipoex.ui.resources.language
import com.anipoex.ui.resources.mobile
import com.anipoex.ui.resources.more_vert
import com.anipoex.ui.resources.open_in_new
import com.anipoex.ui.resources.refresh
import com.anipoex.ui.resources.schedule
import com.anipoex.ui.resources.sync
import com.anipoex.ui.resources.tablet
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.ActionMenu
import com.anipoex.ui.shell.Ask
import com.anipoex.ui.shell.Choice
import com.anipoex.ui.shell.open
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.painterResource

internal fun LazyListScope.syncSettings(state: SyncState, sync: Sync, pickFolder: () -> Unit) {
  val account = state.account
  item("sync") {
    Row(verticalAlignment = Alignment.CenterVertically) {
      Heading("Sync")
      WhenItSyncs(state, Modifier.padding(top = 16.dp))
    }
  }
  item("github") {
    if (account == null) NotConnected { sync.connect() } else GitHub(account, state, sync)
  }
  item("folder") { state.folder?.let { Folder(it, sync, pickFolder) } ?: NoFolder(pickFolder) }
  if (state.connected) item("sync-minutes") {
    ChoiceRow(
      "Check for changes",
      SYNC_MINUTES_NOTE,
      Res.drawable.schedule,
      syncMinutes,
      state.minutes,
      ::syncMinutesLabel,
      sync::every,
    )
  }
  item("sync-note") { Note(SYNC_NOTE) }
  if (state.devices.isNotEmpty()) item("devices") { Heading("Devices") }
  items(state.devices, { "device-${it.id}" }) { Device(it, Modifier.animateItem()) { sync.forget(it) } }
}

@Composable
internal fun Note(text: String) =
  Text(
    text,
    Modifier.padding(16.dp, 4.dp, 16.dp, 16.dp),
    color = MaterialTheme.colorScheme.onSurfaceVariant,
    style = MaterialTheme.typography.bodySmall,
  )

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun WhenItSyncs(state: SyncState, modifier: Modifier) {
  val tooltip = rememberTooltipState(isPersistent = true)
  val scope = rememberCoroutineScope()
  TooltipBox(
    TooltipDefaults.rememberTooltipPositionProvider(TooltipAnchorPosition.Below),
    { RichTooltip(title = { Text(SYNC_HELP) }) { Text(state.moments) } },
    tooltip,
    modifier,
    enableUserInput = false,
  ) {
    Action(Res.drawable.info, SYNC_HELP) { scope.launch { tooltip.show() } }
  }
}

@Composable
private fun NotConnected(onConnect: () -> Unit) =
  ListItem(
    headlineContent = { Text("GitHub") },
    supportingContent = { Text("Not connected") },
    leadingContent = { Icon(painterResource(Res.drawable.sync), null) },
    trailingContent = { FilledTonalButton(onConnect) { Text("Connect") } },
  )

@Composable
private fun NoFolder(onChoose: () -> Unit) =
  ListItem(
    headlineContent = { Text("Folder") },
    supportingContent = { Text(FOLDER_NOTE) },
    leadingContent = { Icon(painterResource(Res.drawable.folder), null) },
    trailingContent = { FilledTonalButton(onChoose) { Text("Choose") } },
  )

@Composable
private fun Folder(folder: SyncFolder, sync: Sync, pickFolder: () -> Unit) {
  var menu by remember { mutableStateOf(false) }
  var leaving by remember { mutableStateOf(false) }
  ListItem(
    headlineContent = { Text(folder.name) },
    Modifier.clickable(onClickLabel = "Actions", role = Role.Button) { menu = true },
    supportingContent = { Status(folder.status(), failed = !folder.busy && folder.problem != null) },
    leadingContent = { Icon(painterResource(Res.drawable.folder), "Folder") },
    trailingContent = {
      SyncNow(folder.busy, sync)
      ActionMenu(
        menu,
        { menu = false },
        listOf(
          Choice("Sync now", Res.drawable.refresh) { sync.now() },
          Choice("Change folder", Res.drawable.folder, pick = pickFolder),
        ),
        listOf(Choice("Stop syncing", Res.drawable.cloud_off) { leaving = true }),
      )
    },
  )
  if (leaving)
    Ask(stoppingFolder(), { leaving = false }) {
      leaving = false
      sync.stopFolder()
    }
}

@Composable
private fun Status(text: String, failed: Boolean) =
  Text(
    text,
    Modifier.semantics { liveRegion = LiveRegionMode.Polite },
    color = if (failed) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
  )

@Composable
private fun GitHub(account: SyncAccount, state: SyncState, sync: Sync) {
  var menu by remember { mutableStateOf(false) }
  var leaving by remember { mutableStateOf(false) }
  val links = LocalUriHandler.current
  ListItem(
    headlineContent = { Text(account.login) },
    Modifier.clickable(onClickLabel = "Actions", role = Role.Button) { menu = true },
    supportingContent = { Status(state.status(), failed = !state.busy && state.problem != null) },
    leadingContent = { Avatar(account.login, account.avatarUrl) },
    trailingContent = {
      if (state.revoked && !state.busy) FilledTonalButton({ sync.connect() }) { Text("Reconnect") }
      else SyncNow(state.busy, sync)
      ActionMenu(
        menu,
        { menu = false },
        listOfNotNull(
          Choice("Sync now", Res.drawable.refresh) { sync.now() },
          account.gistUrl?.let { Choice("Open gist on GitHub", Res.drawable.open_in_new) { links.open(it) } },
        ),
        listOf(Choice("Disconnect", Res.drawable.cloud_off) { leaving = true }),
      )
    },
  )
  if (leaving)
    Ask(disconnecting(), { leaving = false }) {
      leaving = false
      sync.disconnect()
    }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun SyncNow(busy: Boolean, sync: Sync) {
  if (busy)
    Box(Modifier.size(48.dp), Alignment.Center) {
      LoadingIndicator(Modifier.size(32.dp).semantics { contentDescription = "Syncing" })
    }
  else Action(Res.drawable.refresh, "Sync now") { sync.now() }
}

@Composable
private fun Device(device: SyncedDevice, modifier: Modifier, onForget: () -> Unit) {
  var menu by remember { mutableStateOf(false) }
  var asking by remember { mutableStateOf(false) }
  ListItem(
    headlineContent = { Text(device.title) },
    modifier.semantics(mergeDescendants = device.current) {},
    supportingContent = device.detail()?.let { { Text(it) } },
    leadingContent = { Icon(painterResource(device.kind.icon), null) },
    trailingContent = {
      if (device.current)
        Badge(containerColor = MaterialTheme.colorScheme.primaryContainer) {
          Text("This device", Modifier.padding(4.dp), style = MaterialTheme.typography.labelMedium)
        }
      else
        Box {
          Action(Res.drawable.more_vert, "Actions for ${device.title}") { menu = true }
          ActionMenu(menu, { menu = false }, listOf(Choice("Forget", Res.drawable.delete) { asking = true }))
        }
    },
  )
  if (asking)
    Ask(forgetting(device), { asking = false }) {
      asking = false
      onForget()
    }
}

private val DeviceKind?.icon
  get() =
    when (this) {
      DeviceKind.Phone -> Res.drawable.mobile
      DeviceKind.Tablet -> Res.drawable.tablet
      DeviceKind.Computer -> Res.drawable.computer
      DeviceKind.Browser -> Res.drawable.language
      null -> Res.drawable.devices
    }
