package com.anipoex.ui.settings

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.anipoex.shared.downloads.Downloads
import com.anipoex.shared.home.SavedHomeLayout
import com.anipoex.shared.library.Library
import com.anipoex.shared.session.Session
import com.anipoex.shared.session.SessionState
import com.anipoex.shared.sources.SourceSettings
import com.anipoex.shared.sync.Sync
import com.anipoex.ui.detail.WaitingNote
import com.anipoex.ui.home.HomeLayoutSheet
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.home
import org.jetbrains.compose.resources.painterResource

@Composable
internal fun SettingsPage(
  session: Session,
  library: Library,
  sources: SourceSettings,
  sync: Sync,
  downloads: Downloads,
  homeLayout: SavedHomeLayout,
  openSignIn: () -> Unit,
) {
  val state by session.state.collectAsState()
  val lists by library.state.collectAsState()
  val options by sources.state.collectAsState()
  val synced by sync.state.collectAsState()
  val pickFolder = rememberFolderPicker { sync.useFolder(it) }
  val place by downloads.place.collectAsState()
  val queue by downloads.queue.collectAsState()
  val pickDownloads = rememberFolderPicker { downloads.keepFolder(it) }
  var arranging by rememberSaveable { mutableStateOf(false) }
  if (arranging) HomeLayoutSheet(homeLayout) { arranging = false }
  // Changing many manga offline leaves as many waiting.
  LazyColumn(Modifier.windowInsetsPadding(WindowInsets.safeDrawing).widthIn(max = 640.dp).fillMaxWidth()) {
    item { Account(state, openSignIn, session::signOut) }
    if (lists.waiting.isNotEmpty())
      item { Heading("Not sent yet") }
    items(lists.waiting, { it.manga }) {
      Column {
        Text(it.title.ifEmpty { "Manga ${it.manga}" }, Modifier.padding(horizontal = 16.dp))
        WaitingNote(it, library, Modifier.padding(16.dp, 0.dp, 16.dp, 12.dp))
      }
    }
    item("home-layout") {
      val layout by homeLayout.state.collectAsState()
      ListItem(
        headlineContent = { Text("Home layout") },
        Modifier.clickable(role = Role.Button) { arranging = true },
        supportingContent = { Text(layout.note) },
        leadingContent = { Icon(painterResource(Res.drawable.home), null) },
      )
    }
    syncSettings(synced, sync, pickFolder)
    downloadSettings(place, queue, downloads, pickDownloads)
    sourceSettings(options, sources::setAutoPick, sources::setSlowSkip, sources::move)
  }
  synced.connecting?.let { ConnectSheet(it, onRetry = { sync.connect() }, onDismiss = sync::cancelConnect) }
}

@Composable
internal fun Heading(text: String) =
  Text(
    text,
    Modifier.padding(16.dp, 24.dp, 16.dp, 8.dp).semantics { heading() },
    style = MaterialTheme.typography.titleMedium,
  )

@Composable
private fun Account(state: SessionState, onSignIn: () -> Unit, onSignOut: () -> Unit) {
  when (state) {
    is SessionState.SignedIn ->
      ListItem(
        headlineContent = { Text(state.viewer?.name ?: "Signed in") },
        supportingContent = { Text("AniList") },
        trailingContent = { OutlinedButton(onSignOut) { Text("Sign out") } },
      )
    is SessionState.SignedOut ->
      ListItem(
        headlineContent = { Text("AniList") },
        supportingContent = {
          Text(
            state.problem ?: "Sign in to see your library",
            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            color =
              if (state.problem == null) MaterialTheme.colorScheme.onSurfaceVariant
              else MaterialTheme.colorScheme.error,
          )
        },
        trailingContent = { Button(onSignIn) { Text("Sign in") } },
      )
  }
}
