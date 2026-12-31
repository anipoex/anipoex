package com.anipoex.ui.search

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.platform.LocalFocusManager
import androidx.navigationevent.NavigationEventInfo
import androidx.navigationevent.compose.NavigationBackHandler
import androidx.navigationevent.compose.rememberNavigationEventState
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.layout.Shown
import com.anipoex.shared.library.Library
import com.anipoex.shared.library.SavedListOptions
import com.anipoex.shared.library.plan
import com.anipoex.shared.library.unplan
import com.anipoex.shared.search.MangaSearch
import com.anipoex.shared.search.SearchParams
import com.anipoex.shared.session.SessionState
import com.anipoex.shared.sources.Said
import com.anipoex.ui.Shortcut
import com.anipoex.ui.shell.Message
import com.anipoex.ui.shell.SearchField
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.first

internal class SearchModel(
  val search: MangaSearch,
  val library: Library,
  /** The catalog's cards look like the library's. */
  val options: SavedListOptions,
  val shortcuts: Flow<Shortcut>,
  val openSignIn: () -> Unit,
) {
  private val mutableAdded = MutableSharedFlow<Pair<Said, () -> Unit>>(extraBufferCapacity = 1)

  /** What to say of each manga added from a card, and how to undo it. */
  val added: Flow<Pair<Said, () -> Unit>> = mutableAdded

  fun add(manga: Int) {
    library.plan(manga)
    mutableAdded.tryEmit(Said("Added to Planning", undo = "Undo") to { library.unplan(manga) })
  }
}

/** The way into AniList's catalog: its search, what it finds and, over it, the [manga] opened from there. */
@Composable
internal fun HomePage(
  model: SearchModel,
  session: SessionState,
  compact: Boolean,
  manga: Int?,
  onOpen: (Int?) -> Unit,
  detail: @Composable (Panes, manga: Int, onChange: (Panes) -> Unit) -> Unit,
) {
  val state by model.search.state.collectAsState()
  val searching = state.params != null
  // It closes with the account too, and takes the open manga with it.
  LaunchedEffect(searching) { if (!searching) onOpen(null) }
  LaunchedEffect(model) {
    model.shortcuts.collect { if (it == Shortcut.Tab) model.search.close() }
  }
  NavigationBackHandler(rememberNavigationEventState(NavigationEventInfo.None), isBackEnabled = searching) {
    if (manga != null) onOpen(null) else model.search.close()
  }
  // The results come back as they were.
  val kept = rememberSaveableStateHolder()
  when {
    session is SessionState.SignedOut ->
      Message(
        "Every manga on AniList",
        session.problem ?: "Sign in to search them.",
        "Sign in" to model.openSignIn,
      )
    manga != null && searching ->
      BoxWithConstraints {
        val panes = Panes(maxWidth.value.toInt(), compact, manga, Shown.Detail)
        detail(panes, manga) { onOpen(null) }
      }
    else -> kept.SaveableStateProvider("search") { Search(model, onOpen) }
  }
}

@Composable
private fun Search(model: SearchModel, onOpen: (Int) -> Unit) {
  val search = model.search
  val state by search.state.collectAsState()
  val params = state.params
  val text = params?.text.orEmpty()
  val field = rememberTextFieldState(text)
  LaunchedEffect(text) {
    field.setTextAndPlaceCursorAtEnd(text)
    if (text.isEmpty()) return@LaunchedEffect
    // A phone's keyboard can't submit an empty field.
    snapshotFlow { field.text.isEmpty() }.first { it }
    search.submit("")
  }
  val request = remember { FocusRequester() }
  LaunchedEffect(model) { model.shortcuts.collect { if (it == Shortcut.Find) request.requestFocus() } }

  val grid = rememberLazyGridState()
  // Another question starts at the top; coming back from a manga stays in place.
  val asked = remember { arrayOf(params) }
  LaunchedEffect(params) {
    if (asked[0] != params) grid.requestScrollToItem(0)
    asked[0] = params
  }
  val scrolled by remember { derivedStateOf { grid.canScrollBackward } }
  val focus = LocalFocusManager.current
  // The suggestions count: a press on one takes the focus out of the field.
  var typing by remember { mutableStateOf(false) }
  val draft = field.text.toString().trim()
  val suggesting = typing && draft.isNotEmpty() && draft != text
  Column(Modifier.windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal))) {
    Column(Modifier.onFocusChanged { typing = it.hasFocus }) {
      val colors = MaterialTheme.colorScheme
      val tinted = scrolled && state.found.items.isNotEmpty() && !suggesting
      Box(
        Modifier.background(if (tinted) colors.surfaceContainer else colors.surface)
          .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Top))
      ) {
        val back = search::close.takeIf { params != null }
        SearchField(field, "Search AniList", tinted, request, search::submit, text, back)
      }
      if (suggesting)
        Suggestions(search, draft, onForget = {
          // The button goes with them, and its focus would close the suggestions.
          request.requestFocus()
          search.forget()
        }) {
          focus.clearFocus()
          field.setTextAndPlaceCursorAtEnd(it)
          search.submit(it)
        }
    }
    if (suggesting) return@Column
    if (params != null) Results(model, state, grid, onOpen)
    else
      Message(
        "Every manga on AniList",
        "Search by title, or browse and narrow it down.",
        "Browse popular manga" to { search.open(SearchParams()) },
      )
  }
}
