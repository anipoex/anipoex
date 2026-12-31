package com.anipoex.ui.settings

import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.Button
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.navigationevent.NavigationEventInfo
import androidx.navigationevent.compose.NavigationBackHandler
import androidx.navigationevent.compose.rememberNavigationEventState
import com.anipoex.shared.Anipoex
import com.anipoex.shared.activity.ActivityFilter
import com.anipoex.shared.session.SessionState
import com.anipoex.shared.settings.SettingsPage
import com.anipoex.ui.Shortcut
import com.anipoex.ui.activity.ActivityPage
import com.anipoex.ui.home.homeLayoutRows
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.stats.StatsPage
import kotlinx.coroutines.flow.Flow

/** The index and what is open over it. */
@Composable
internal fun SettingsPane(
  anipoex: Anipoex,
  shortcuts: Flow<Shortcut>,
  openSignIn: () -> Unit,
  place: SettingsPlace,
  onPlace: (SettingsPlace) -> Unit,
  detail: @Composable (manga: Int, onOpen: (Int?) -> Unit) -> Unit,
) {
  val session by anipoex.session.state.collectAsState()
  val list = rememberLazyListState()
  val open = { manga: Int? -> onPlace(place.copy(manga = manga)) }
  val push = { page: SettingsPage -> onPlace(place.copy(pages = place.pages + page)) }
  LaunchedEffect(session is SessionState.SignedOut) { if (session is SessionState.SignedOut) open(null) }
  val back = { onPlace(place.back()) }
  val leave by rememberUpdatedState(back.takeUnless { place.isIndex })
  LaunchedEffect(shortcuts) {
    shortcuts.collect { if (it == Shortcut.Tab) leave?.invoke() ?: list.animateScrollToItem(0) }
  }
  val event = rememberNavigationEventState(NavigationEventInfo.None)
  NavigationBackHandler(event, isBackEnabled = !place.isIndex, onBackCompleted = back)
  // The page under another comes back as it was.
  val kept = rememberSaveableStateHolder()
  val page = place.pages.lastOrNull()
  if (place.manga != null) detail(place.manga, open)
  else if (page == null) {
    val values by anipoex.settingsIndex.values.collectAsState()
    val badge by anipoex.activity.badge.collectAsState()
    SettingsIndexPage(session, values, badge, list) {
      if (it == SettingsPage.Activity) anipoex.activity.filter(ActivityFilter.All)
      push(it)
    }
  } else kept.SaveableStateProvider(page) { Page(page, anipoex, openSignIn, push, open, back) }
}

@Composable
private fun Page(
  page: SettingsPage,
  anipoex: Anipoex,
  openSignIn: () -> Unit,
  onPage: (SettingsPage) -> Unit,
  onOpen: (manga: Int) -> Unit,
  onBack: () -> Unit,
) {
  when (page) {
    SettingsPage.Account -> {
      val session by anipoex.session.state.collectAsState()
      PageFrame(page.title, onBack) { item("account") { Account(session, openSignIn, anipoex.session::signOut) } }
    }
    SettingsPage.Activity ->
      ActivityPage(anipoex.activity, { anipoex.libraryScan.start() }, onOpen, { onPage(SettingsPage.Sync) }, onBack)
    SettingsPage.Home -> {
      val saved = anipoex.homeLayout
      val layout by saved.state.collectAsState()
      PageFrame(page.title, onBack, GUTTER) { homeLayoutRows(layout, saved) }
    }
    SettingsPage.Stats -> StatsPage(anipoex.stats, onOpen, onBack)
    SettingsPage.Appearance -> {
      val saved = anipoex.theme
      val theme by saved.state.collectAsState()
      PageFrame(page.title, onBack) { appearance(theme, saved::set, saved::set) }
    }
    SettingsPage.About -> PageFrame(page.title, onBack) { about(anipoex.version) }
    SettingsPage.Sync -> {
      val sync = anipoex.sync
      val state by sync.state.collectAsState()
      val refresh = anipoex.listRefresh
      val options by refresh.state.collectAsState()
      val pickFolder = rememberFolderPicker { sync.useFolder(it) }
      PageFrame(page.title, onBack, actions = { WhenItSyncs(state) }) {
        syncSettings(state, sync, pickFolder)
        refreshSettings(options, refresh::setOnOpen, refresh::setMinutes)
      }
      state.connecting?.let { ConnectSheet(it, onRetry = { sync.connect() }, onDismiss = sync::cancelConnect) }
    }
    SettingsPage.Sources -> {
      val sources = anipoex.sourceSettings
      val options by sources.state.collectAsState()
      val dns by anipoex.dns.state.collectAsState()
      val notices by anipoex.notices.state.collectAsState()
      LaunchedEffect(anipoex) { anipoex.dns.opened() }
      PageFrame(page.title, onBack) {
        notices?.let { noticeSettings(it, anipoex.notices::setOn, anipoex.notices::openSettings) }
        sourceSettings(options, dns, sources::setAutoPick, sources::setSlowSkip, anipoex.dns::set, sources::move)
      }
    }
    SettingsPage.Downloads -> {
      val downloads = anipoex.downloads
      val place by downloads.place.collectAsState()
      val queue by downloads.queue.collectAsState()
      val pickFolder = rememberFolderPicker { downloads.keepFolder(it) }
      val showQueue = {
        anipoex.activity.filter(ActivityFilter.Downloads)
        onPage(SettingsPage.Activity)
      }
      PageFrame(page.title, onBack) { downloadSettings(place, queue, downloads, showQueue, pickFolder) }
    }
  }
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
