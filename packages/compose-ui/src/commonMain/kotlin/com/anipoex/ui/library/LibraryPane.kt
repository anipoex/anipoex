package com.anipoex.ui.library

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.layout.windowInsetsTopHeight
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.PagerState
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.AssistChip
import androidx.compose.material3.AssistChipDefaults
import androidx.compose.material3.Badge
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FloatingToolbarDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.PrimaryScrollableTabRow
import androidx.compose.material3.SearchBarDefaults
import androidx.compose.material3.SelectableDropdownMenuItem
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.PullToRefreshDefaults
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.material3.rememberSearchBarState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalViewConfiguration
import androidx.compose.ui.platform.ViewConfiguration
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.navigationevent.NavigationEventInfo
import androidx.navigationevent.compose.NavigationBackHandler
import androidx.navigationevent.compose.rememberNavigationEventState
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.library.Library
import com.anipoex.shared.library.LibraryState
import com.anipoex.shared.library.MangaList
import com.anipoex.shared.library.SavedListOptions
import com.anipoex.shared.library.Selection
import com.anipoex.shared.session.SessionState
import com.anipoex.ui.Shortcut
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_back
import com.anipoex.ui.resources.arrow_drop_down
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.edit_note
import com.anipoex.ui.resources.filter_list
import com.anipoex.ui.resources.search
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.ActionGroup
import com.anipoex.ui.shell.LayoutMenu
import com.anipoex.ui.shell.Message
import kotlin.math.roundToInt
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.joinAll
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.painterResource

// A thumb's arc starts sideways: at the usual slop the pager took it, and the
// list under it ignored the whole drag.
private const val PAGER_SLOP = 2

private const val SEARCH_WAIT = 150L

/** The field and its margins. */
internal val SEARCH_HEIGHT = 64.dp

/** Under this width the tabs hide most lists: a menu shows them all. */
private const val TABS_FROM = 690

/** What the library's page needs, and what it already worked out. */
internal class LibraryModel(
  val library: Library,
  val options: SavedListOptions,
  val shortcuts: Flow<Shortcut>,
  val openSignIn: () -> Unit,
) {
  /** The last result of each list: a page that comes back starts full. */
  val pages = mutableMapOf<String, MangaPage>()

  /** Of the list on screen, which doesn't change meanwhile. */
  var selection by mutableStateOf(Selection())
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun LibraryPane(model: LibraryModel, session: SessionState, panes: Panes, onChange: (Panes) -> Unit) {
  val state by model.library.state.collectAsState()
  when {
    // Nothing of one account may reach the next.
    state.lists.isNotEmpty() ->
      key((session as? SessionState.SignedIn)?.viewer?.id) { Lists(model, state, panes, onChange) }
    state.loading -> Box(Modifier.fillMaxSize(), Alignment.Center) { LoadingIndicator() }
    state.failed ->
      Message(
        "Couldn't load your library",
        "Check your connection and try again.",
        "Retry" to { model.library.refresh() },
      )
    else ->
      Message(
        "Your library lives in AniList",
        (session as? SessionState.SignedOut)?.problem ?: "Sign in to see your lists.",
        "Sign in" to model.openSignIn,
      )
  }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun Lists(model: LibraryModel, state: LibraryState, panes: Panes, onChange: (Panes) -> Unit) {
  val options by model.options.state.collectAsState()
  var optionsOpen by rememberSaveable { mutableStateOf(false) }
  var managing by rememberSaveable { mutableStateOf(false) }
  val field = rememberTextFieldState()
  var search by rememberSaveable { mutableStateOf("") }
  LaunchedEffect(field) {
    snapshotFlow { field.text.toString() }
      .collectLatest {
        delay(SEARCH_WAIT)
        search = it
      }
  }

  // No snap: the content sits under the bar, so a bar springing back undid
  // every drag shorter than half its height.
  val compact by rememberUpdatedState(panes.compact)
  val selecting = model.selection.active
  val bar =
    TopAppBarDefaults.enterAlwaysScrollBehavior(
      canScroll = { compact && !model.selection.active },
      snapAnimationSpec = null,
    )
  // A wide window's background is tinted already, scrolled or not.
  val tinted by remember { derivedStateOf { !compact || bar.state.contentOffset < -1f } }
  val color by
    animateColorAsState(
      if (tinted) MaterialTheme.colorScheme.surfaceContainer else MaterialTheme.colorScheme.surface,
      MaterialTheme.motionScheme.defaultEffectsSpec(),
    )
  LaunchedEffect(compact, selecting) { if (!compact || selecting) bar.state.heightOffset = 0f }
  LaunchedEffect(bar) {
    // The bar counts a pull to refresh as content scrolled, the other way.
    snapshotFlow { bar.state.contentOffset }.collect { if (it > 0f) bar.state.contentOffset = 0f }
  }
  val pager = rememberPagerState { state.lists.size }
  LaunchedEffect(pager) {
    snapshotFlow { pager.settledPage }
      .collect {
        // The new page may sit anywhere: show the bar again, unscrolled.
        bar.state.heightOffset = 0f
        bar.state.contentOffset = 0f
      }
  }

  val list = state.lists[pager.currentPage.coerceAtMost(state.lists.lastIndex)].key
  LaunchedEffect(state.revision) {
    // When the lists change, the pager only finds its page again as it lays out.
    withFrameNanos {}
    val open = state.lists[pager.currentPage.coerceAtMost(state.lists.lastIndex)].key
    model.selection = model.selection.kept(model.library.ids(open))
  }
  DisposableEffect(model) { onDispose { model.selection = Selection() } }
  NavigationBackHandler(rememberNavigationEventState(NavigationEventInfo.None), isBackEnabled = selecting) {
    model.selection = Selection()
  }

  val snackbars = remember { SnackbarHostState() }
  val scope = rememberCoroutineScope()
  var pulled by remember { mutableStateOf(false) }
  val refresh: () -> Unit = {
    scope.launch {
      pulled = true
      // An answer within a frame would leave the indicator hanging.
      joinAll(model.library.refresh(), launch { delay(500) })
      pulled = false
      if (model.library.state.value.failed) snackbars.showSnackbar("Couldn't refresh your library")
    }
  }

  val searchFocus = remember { FocusRequester() }
  LaunchedEffect(model) {
    model.shortcuts.collect {
      when (it) {
        Shortcut.Find -> {
          bar.state.heightOffset = 0f
          searchFocus.requestFocus()
        }
        Shortcut.Refresh -> refresh()
      }
    }
  }

  val beside = panes.fits && panes.x < panes.width
  val sides = if (beside) WindowInsetsSides.Start else WindowInsetsSides.Horizontal
  Box(Modifier.windowInsetsPadding(WindowInsets.safeDrawing.only(sides))) {
    Column(Modifier.nestedScroll(bar.nestedScrollConnection)) {
      Spacer(Modifier.fillMaxWidth().background(color).windowInsetsTopHeight(WindowInsets.safeDrawing))
      Box(
        Modifier.clipToBounds()
          .layout { measurable, constraints ->
            val content = measurable.measure(constraints)
            bar.state.heightOffsetLimit = -content.height.toFloat()
            val offset = bar.state.heightOffset.roundToInt()
            layout(content.width, (content.height + offset).coerceAtLeast(0)) { content.place(0, offset) }
          }
          .background(color)
      ) {
        Column {
          val inMenu = panes.fits && panes.x <= TABS_FROM
          if (selecting)
            Box(Modifier.padding(horizontal = 4.dp)) {
              SelectBar(model.selection, model.pages[list]?.manga.orEmpty().map { it.id }) { model.selection = it }
            }
          else Row(Modifier.padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            SearchField(field, tinted, searchFocus, Modifier.weight(1f))
            IconButton({ optionsOpen = true }) {
              Icon(
                painterResource(Res.drawable.filter_list),
                if (options.filtered) "List options, filtered" else "List options",
                tint =
                  if (options.filtered) MaterialTheme.colorScheme.primary
                  else MaterialTheme.colorScheme.onSurfaceVariant,
              )
            }
            if (!inMenu) Action(Res.drawable.edit_note, "Manage lists") { managing = true }
            if (panes.fits) LayoutMenu(panes, options, model.options::set, onChange)
          }
          if (inMenu) ListMenu(state.lists, pager, !selecting) { managing = true }
          else ListTabs(state.lists, pager, !selecting)
        }
      }

      val touch = LocalViewConfiguration.current
      val pagerTouch =
        remember(touch) {
          object : ViewConfiguration by touch {
            override val touchSlop
              get() = touch.touchSlop * PAGER_SLOP
          }
        }
      val pull = rememberPullToRefreshState()
      // A wheel never lets go, which left the indicator hanging.
      var pressed by remember { mutableStateOf(false) }
      PullToRefreshBox(
        pulled,
        refresh,
        Modifier.weight(1f).pointerInput(Unit) {
          awaitPointerEventScope {
            while (true) pressed = awaitPointerEvent(PointerEventPass.Initial).changes.any { it.pressed }
          }
        },
        pull,
        enabled = pressed,
        indicator = { PullToRefreshDefaults.LoadingIndicator(pull, pulled, Modifier.align(Alignment.TopCenter)) },
      ) {
        CompositionLocalProvider(LocalViewConfiguration provides pagerTouch) {
          HorizontalPager(
            pager,
            Modifier.fillMaxSize().clipToBounds(),
            userScrollEnabled = !selecting,
            key = { state.lists[it].key },
          ) {
            CompositionLocalProvider(LocalViewConfiguration provides touch) {
              MangaListPage(model, state.lists[it].key, state.revision, search, options, panes, onChange)
            }
          }
        }
      }
    }
    if (selecting)
      SelectToolbar(
        model.library,
        model.selection.picked,
        state.revision,
        { managing = true },
        Modifier.align(Alignment.BottomCenter)
          .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom))
          .padding(FloatingToolbarDefaults.ScreenOffset),
      )
    val above = if (selecting) SELECT_TOOLBAR else 0.dp
    SnackbarHost(snackbars, Modifier.align(Alignment.BottomCenter).padding(bottom = above))
  }

  if (managing)
    ManageListsSheet(
      model.library,
      state.lists.filter { it.custom },
      onDelete = {
        val shown = it.key == list
        // Not in the sheet's scope, which ends as it closes.
        scope
          .async {
            val problem = model.library.deleteList(it.title)
            // The next list would take its place.
            if (shown && problem == null) pager.scrollToPage(0)
            if (problem != null && !managing) launch { snackbars.showSnackbar(problem) }
            problem
          }
          .await()
      },
    ) {
      managing = false
    }
  if (optionsOpen) {
    ListOptionsSheet(options, panes.x, model.options::set) { optionsOpen = false }
  }
}

@Composable
private fun ListTabs(lists: List<MangaList>, pager: PagerState, enabled: Boolean) {
  val scope = rememberCoroutineScope()
  val chosen = pager.currentPage.coerceAtMost(lists.lastIndex)
  // A tab brings its own 16dp.
  PrimaryScrollableTabRow(chosen, containerColor = Color.Transparent, edgePadding = 0.dp) {
    lists.forEachIndexed { index, list ->
      Tab(
        selected = index == chosen,
        onClick = { scope.launch { pager.animateScrollToPage(index) } },
        Modifier.semantics { contentDescription = "${list.title}, ${list.count}" },
        enabled = enabled,
        text = {
          Row(
            Modifier.clearAndSetSemantics {},
            Arrangement.spacedBy(8.dp),
            Alignment.CenterVertically,
          ) {
            Text(list.title, maxLines = 1)
            Badge(
              containerColor = MaterialTheme.colorScheme.secondaryContainer,
              contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
            ) {
              Text("${list.count}")
            }
          }
        },
      )
    }
  }
}

@Composable
private fun ListMenu(lists: List<MangaList>, pager: PagerState, enabled: Boolean, onManage: () -> Unit) {
  val scope = rememberCoroutineScope()
  val chosen = pager.currentPage.coerceAtMost(lists.lastIndex)
  var open by remember { mutableStateOf(false) }
  Box(Modifier.padding(horizontal = GUTTER)) {
    AssistChip(
      { open = true },
      { Text("${lists[chosen].title} · ${lists[chosen].count}") },
      enabled = enabled,
      leadingIcon = { Icon(painterResource(lists[chosen].icon), null, Modifier.size(AssistChipDefaults.IconSize)) },
      trailingIcon = { Icon(painterResource(Res.drawable.arrow_drop_down), "Change list") },
    )
    DropdownMenuPopup(open, { open = false }) {
      DropdownMenuGroup(MenuDefaults.groupShape(0, 2)) {
        lists.forEachIndexed { index, list ->
          SelectableDropdownMenuItem(
            selected = index == chosen,
            onClick = {
              open = false
              scope.launch { pager.animateScrollToPage(index) }
            },
            text = { Text(list.title) },
            leadingIcon = { Icon(painterResource(list.icon), null) },
            selectedLeadingIcon = { Icon(painterResource(list.icon), null) },
            shapes = MenuDefaults.itemShape(index, lists.size),
            trailingContent = { Text("${list.count}") },
          )
        }
      }
      ActionGroup(listOf(manageLists(onManage)), { open = false }, 1, 2)
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SearchField(field: TextFieldState, tinted: Boolean, request: FocusRequester, modifier: Modifier) {
  val focus = LocalFocusManager.current
  val interaction = remember { MutableInteractionSource() }
  val focused by interaction.collectIsFocusedAsState()
  fun close() {
    field.clearText()
    focus.clearFocus()
  }
  NavigationBackHandler(
    rememberNavigationEventState(NavigationEventInfo.None),
    isBackEnabled = focused,
    onBackCompleted = ::close,
  )
  Surface(
    modifier.padding(4.dp),
    shape = SearchBarDefaults.inputFieldShape,
    // Lighter than a tinted bar, or the field blends in.
    color =
      if (tinted) MaterialTheme.colorScheme.surfaceBright
      else MaterialTheme.colorScheme.surfaceContainerHigh,
  ) {
    SearchBarDefaults.InputField(
      field,
      rememberSearchBarState(),
      onSearch = { focus.clearFocus() },
      Modifier.focusRequester(request).onPreviewKeyEvent {
        val escape = it.key == Key.Escape
        if (escape) close()
        escape
      },
      placeholder = { Text("Search manga", maxLines = 1) },
      leadingIcon = {
        if (focused) {
          IconButton(::close) { Icon(painterResource(Res.drawable.arrow_back), "Close search") }
        } else {
          Icon(painterResource(Res.drawable.search), null)
        }
      },
      trailingIcon = {
        if (field.text.isNotEmpty()) {
          IconButton({ field.clearText() }) { Icon(painterResource(Res.drawable.close), "Clear search") }
        }
      },
      interactionSource = interaction,
    )
  }
}

/** Nothing of one account may reach the next, whichever page is open. */
@Composable
internal fun ForgetPages(model: LibraryModel) {
  LaunchedEffect(model) { model.library.state.collect { if (it.lists.isEmpty()) model.pages.clear() } }
}
