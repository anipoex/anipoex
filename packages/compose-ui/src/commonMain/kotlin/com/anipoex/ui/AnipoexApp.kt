package com.anipoex.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.MaterialExpressiveTheme
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Surface
import androidx.compose.material3.Typography
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.LifecycleStartEffect
import com.anipoex.shared.Anipoex
import com.anipoex.shared.activity.ActivityFilter
import com.anipoex.shared.activity.unsent
import com.anipoex.shared.community.OpenThread
import com.anipoex.shared.library.Library
import com.anipoex.shared.notices.Opening
import com.anipoex.shared.session.SessionState
import com.anipoex.shared.settings.SettingsPage
import com.anipoex.shared.sources.LibraryScan
import com.anipoex.shared.sources.Said
import com.anipoex.shared.sources.Sources
import com.anipoex.ui.detail.DetailModel
import com.anipoex.ui.detail.DetailPane
import com.anipoex.ui.downloads.Asking
import com.anipoex.ui.extensions.ExtensionsModel
import com.anipoex.ui.extensions.ExtensionsPage
import com.anipoex.ui.home.HomeModel
import com.anipoex.ui.library.ForgetPages
import com.anipoex.ui.library.LibraryModel
import com.anipoex.ui.library.LibraryPane
import com.anipoex.ui.library.SELECT_TOOLBAR
import com.anipoex.ui.reader.ReaderLayer
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.maple_mono_bold
import com.anipoex.ui.resources.maple_mono_medium
import com.anipoex.ui.resources.maple_mono_regular
import com.anipoex.ui.resources.maple_mono_semibold
import com.anipoex.ui.search.HomePage
import com.anipoex.ui.search.SearchModel
import com.anipoex.ui.settings.SettingsPane
import com.anipoex.ui.settings.SettingsPlace
import com.anipoex.ui.settings.SettingsPlaceSaver
import com.anipoex.ui.shell.AdaptiveShell
import com.anipoex.ui.shell.Destination
import com.anipoex.ui.shell.LocalDark
import com.anipoex.ui.shell.MangaOver
import com.anipoex.ui.shell.Messages
import com.anipoex.ui.shell.SystemBars
import com.anipoex.ui.shell.colors
import com.anipoex.ui.shell.isDark
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.mapNotNull
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.Font

/** What the open page is asked for from outside it: the desktop's keys, or its own tab. */
enum class Shortcut {
  Find,
  Refresh,
  /** Its tab, pressed while it is open. */
  Tab,
}

@Composable
fun AnipoexApp(
  anipoex: Anipoex,
  openSignIn: () -> Unit,
  shortcuts: Flow<Shortcut> = emptyFlow(),
) {
  val tabs = remember { MutableSharedFlow<Shortcut>(extraBufferCapacity = 1) }
  val asked = remember(shortcuts) { merge(shortcuts, tabs) }
  var destination by rememberSaveable { mutableStateOf(Destination.Manga) }
  var place by rememberSaveable(stateSaver = SettingsPlaceSaver) { mutableStateOf(SettingsPlace()) }
  var found by rememberSaveable { mutableStateOf<Int?>(null) }
  val openActivity = { filter: ActivityFilter ->
    anipoex.activity.filter(filter)
    place = SettingsPlace(listOf(SettingsPage.Activity))
    destination = Destination.Settings
  }
  val library = remember(anipoex) {
    anipoex.run {
      LibraryModel(
        this.library, listOptions, libraryScan, downloads, tracker, asked, { openActivity(ActivityFilter.Scans) },
        openSignIn,
      )
    }
  }
  val search = remember(anipoex) {
    anipoex.run { SearchModel(this.search, this.library, listOptions, asked, openSignIn) }
  }
  val detail = remember(anipoex) {
    anipoex.run {
      DetailModel(
        this.library,
        details,
        reviews,
        threads,
        openThread,
        sources,
        reader,
        downloads,
        sequels,
        tracker,
        search::tell,
      )
    }
  }
  val home = remember(anipoex) { anipoex.run { HomeModel(this.home, homeLayout, sequels, reader, stats) } }
  val extensions = remember(anipoex) { ExtensionsModel(anipoex.catalog, asked) }
  val updates by remember(anipoex) { anipoex.catalog.state.map { it.updates } }.collectAsState(0)
  val unsent by anipoex.activity.badge.collectAsState()
  LaunchedEffect(anipoex) { anipoex.catalog.check() }
  val others =
    remember(anipoex) {
      anipoex.run {
        merge(
          catalog.problems, sources.problems, libraryScan.problems, sync.said, reader.said, downloads.said,
          dns.problems,
        )
      }
    }
  val notes =
    remember(anipoex) {
      val view = {
        anipoex.reader.close()
        openActivity(ActivityFilter.Send)
      }
      anipoex.connection.said.map { it to view }
    }
  val session by anipoex.session.state.collectAsState()
  ForgetPages(library)
  val opening by anipoex.notices.opening.collectAsState()
  LaunchedEffect(opening) {
    val asks = opening ?: return@LaunchedEffect
    anipoex.reader.close()
    when (asks) {
      is Opening.Manga -> {
        found = asks.id
        destination = Destination.Home
      }
      is Opening.Activity -> openActivity(asks.filter)
    }
    anipoex.notices.taken()
  }
  LifecycleResumeEffect(anipoex) {
    anipoex.front(true)
    anipoex.notices.opened()
    anipoex.library.opened()
    anipoex.downloads.opened()
    anipoex.sync.cameBack()
    onPauseOrDispose { anipoex.front(false) }
  }
  LifecycleStartEffect(anipoex) {
    onStopOrDispose {
      // First, so that what it keeps is sent too.
      anipoex.reader.left()
      anipoex.sync.left()
    }
  }
  val theme by anipoex.theme.state.collectAsState()
  val dark = theme.mode.isDark()
  SystemBars(dark)
  CompositionLocalProvider(LocalDark provides dark) {
    MaterialExpressiveTheme(
      theme.palette.colors(dark),
      typography = Typography(appFont()),
    ) {
      Surface(Modifier.fillMaxSize()) {
        ReaderLayer(anipoex.reader) {
          AdaptiveShell(
            anipoex.panes,
            destination,
            { destination = it },
            {
              when (it) {
                Destination.Extensions -> updates to if (updates == 1) "1 update" else "$updates updates"
                Destination.Settings -> unsent to unsent(unsent)
                else -> null
              }?.takeIf { (count) -> count > 0 }
            },
            library.selection.active,
            signedIn = session !is SessionState.SignedOut,
            onAgain = { tabs.tryEmit(Shortcut.Tab) },
            library = { panes, onChange -> LibraryPane(library, session, panes, onChange) },
            detail = { panes, manga, onChange ->
              DetailPane(detail, panes, manga, onChange)
            },
            home = { compact ->
              HomePage(search, home, session, compact, found, { found = it }) { panes, open, onChange ->
                DetailPane(detail, panes, open, onChange)
              }
            },
            extensions = { ExtensionsPage(extensions) },
            settings = { compact ->
              val choose = { manga: Int -> detail.editing = manga }
              SettingsPane(anipoex, asked, openSignIn, place, { place = it }, choose) { manga, onOpen ->
                MangaOver(manga, compact, onOpen) { panes, open, onChange -> DetailPane(detail, panes, open, onChange) }
              }
            },
            fromSettings = place.manga,
            fromHome = found,
          )
        }
        Problems(
          anipoex.library,
          anipoex.openThread,
          others,
          library.selection.active,
          anipoex.sources,
          anipoex.libraryScan,
          detail.messages,
          search.added,
          notes,
        )
        Asking(anipoex.downloads)
      }
    }
  }
}

/** A change can fail long after its sheet closed, on any page; a deleted thread closes its own. */
@Composable
internal fun Problems(
  library: Library,
  openThread: OpenThread,
  others: Flow<String> = emptyFlow(),
  selecting: Boolean = false,
  sources: Sources? = null,
  scan: LibraryScan? = null,
  messages: Messages = remember { Messages() },
  added: Flow<Pair<Said, () -> Unit>> = emptyFlow(),
  /** What can wait until an undo is gone. */
  notes: Flow<Pair<Said, () -> Unit>> = emptyFlow(),
) {
  val snackbars = messages.snackbars
  suspend fun say(said: Said, press: () -> Unit) {
    val answer = snackbars.showSnackbar(said.text, said.undo, duration = SnackbarDuration.Long)
    if (answer == SnackbarResult.ActionPerformed) press()
  }
  LaunchedEffect(notes) { notes.collectLatest { (said, press) -> say(said, press) } }
  LaunchedEffect(sources, scan, added) {
    val changes =
      listOfNotNull(
        sources?.run { switched.map { it to ::undo } },
        scan?.run { said.map { it to ::undo } },
        added,
      )
    // The next change takes the place of the last one, whose undo is gone.
    changes.merge().collectLatest { (said, undo) -> say(said, undo) }
  }
  LaunchedEffect(library, openThread, others) {
    launch { merge(library.problems, openThread.problems, others).collect { snackbars.showSnackbar(it) } }
    openThread.state.mapNotNull { it.gone }.collect {
      openThread.close()
      snackbars.showSnackbar(it)
    }
  }
  val above = if (selecting) SELECT_TOOLBAR else 80.dp
  Box(Modifier.fillMaxSize().safeDrawingPadding().padding(bottom = above), Alignment.BottomCenter) {
    if (!messages.inSheet) SnackbarHost(snackbars)
  }
}

/** Which font the whole app has, chosen only here. */
@Composable
private fun appFont() =
  FontFamily(
    Font(Res.font.maple_mono_regular, FontWeight.Normal),
    Font(Res.font.maple_mono_medium, FontWeight.Medium),
    Font(Res.font.maple_mono_semibold, FontWeight.SemiBold),
    Font(Res.font.maple_mono_bold, FontWeight.Bold),
  )
