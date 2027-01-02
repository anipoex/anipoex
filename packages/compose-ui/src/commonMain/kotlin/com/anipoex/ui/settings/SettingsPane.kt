package com.anipoex.ui.settings

import androidx.compose.foundation.layout.Column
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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.navigationevent.NavigationEventInfo
import androidx.navigationevent.compose.NavigationBackHandler
import androidx.navigationevent.compose.rememberNavigationEventState
import com.anipoex.shared.Anipoex
import com.anipoex.shared.activity.ActivityFilter
import com.anipoex.shared.community.Confirm
import com.anipoex.shared.session.SessionState
import com.anipoex.shared.settings.SettingsPage
import com.anipoex.shared.trackers.SITE
import com.anipoex.shared.trackers.TrackerState
import com.anipoex.ui.Shortcut
import com.anipoex.ui.activity.ActivityPage
import com.anipoex.ui.home.homeLayoutRows
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.shell.Ask
import com.anipoex.ui.stats.StatsPage
import com.anipoex.ui.trackers.SignInSheet
import kotlinx.coroutines.flow.Flow

/** The index and what is open over it. */
@Composable
internal fun SettingsPane(
  anipoex: Anipoex,
  shortcuts: Flow<Shortcut>,
  openSignIn: () -> Unit,
  place: SettingsPlace,
  onPlace: (SettingsPlace) -> Unit,
  /** Opens its tracking sheet once its page is there. */
  onChoose: (manga: Int) -> Unit,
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
  } else kept.SaveableStateProvider(page) {
    val choose = { manga: Int ->
      onChoose(manga)
      open(manga)
    }
    Page(page, anipoex, openSignIn, push, open, choose, back)
  }
}

@Composable
private fun Page(
  page: SettingsPage,
  anipoex: Anipoex,
  openSignIn: () -> Unit,
  onPage: (SettingsPage) -> Unit,
  onOpen: (manga: Int) -> Unit,
  onChoose: (manga: Int) -> Unit,
  onBack: () -> Unit,
) {
  when (page) {
    SettingsPage.Account -> {
      val session by anipoex.session.state.collectAsState()
      val site by anipoex.tracker.state.collectAsState()
      var leaving by remember { mutableStateOf<Leaving?>(null) }
      var signingIn by remember { mutableStateOf(false) }
      fun leave(signOut: () -> Unit) = site.leaving()?.let { leaving = Leaving(it, signOut) } ?: signOut()
      PageFrame(page.title, onBack) {
        item("account") { Account(session, openSignIn) { leave(anipoex.session::signOut) } }
        // What is sent there is what AniList has.
        if (session is SessionState.SignedIn) {
          item("also") { Heading("Also send saves to") }
          item("site") { SiteAccount(site, { signingIn = true }) { leave(anipoex.tracker::signOut) } }
        }
      }
      if (signingIn) SignInSheet(anipoex.tracker) { signingIn = false }
      leaving?.let {
        Ask(it.ask, { leaving = null }) {
          leaving = null
          it.signOut()
        }
      }
    }
    SettingsPage.Activity ->
      ActivityPage(
        anipoex.activity, anipoex.tracker, { anipoex.libraryScan.start() }, onOpen, onChoose,
        { onPage(SettingsPage.Sync) }, onBack,
      )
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

private class Leaving(val ask: Confirm, val signOut: () -> Unit)

/** The user's account on MangaUpdates. */
@Composable
internal fun SiteAccount(state: TrackerState, onSignIn: () -> Unit, onSignOut: () -> Unit) {
  val name = state.name
  ListItem(
    headlineContent = { Text(SITE) },
    supportingContent = {
      Text(
        when {
          name == null -> "Your saves can go to your list there too"
          state.expired -> "Sign in again as $name to send what waits"
          else -> "Signed in as $name"
        },
        color = MaterialTheme.colorScheme.run { if (state.expired) error else onSurfaceVariant },
      )
    },
    trailingContent = {
      // A lapsed one can be given up too.
      // One over the other: large text leaves the line beside them no room.
      Column(horizontalAlignment = Alignment.End) {
        if (name != null) OutlinedButton(onSignOut, spoken("Sign out of $SITE")) { Text("Sign out") }
        if (name == null || state.expired) Button(onSignIn, spoken("Sign in to $SITE")) { Text("Sign in") }
      }
    },
  )
}

private fun spoken(label: String) = Modifier.semantics { contentDescription = label }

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
