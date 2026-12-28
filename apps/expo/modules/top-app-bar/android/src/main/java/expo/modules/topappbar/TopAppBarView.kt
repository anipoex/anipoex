package expo.modules.topappbar

import android.view.View
import android.view.ViewGroup
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.shrinkHorizontally
import androidx.compose.animation.fadeOut
import androidx.compose.animation.fadeIn
import androidx.compose.animation.expandHorizontally
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Badge
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PrimaryScrollableTabRow
import androidx.compose.material3.SearchBarDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.rememberSearchBarState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalViewConfiguration
import androidx.compose.ui.platform.ViewConfiguration
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.view.size
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.views.ComposeProps
import expo.modules.kotlin.views.ExpoComposeView
import expo.modules.kotlin.views.FunctionalComposableScope
import expo.modules.ui.ModifierList
import expo.modules.ui.ModifierRegistry
import expo.modules.ui.UIComposableScope
import expo.modules.ui.composeOrNull
import expo.modules.ui.isSlotView
import expo.modules.ui.isSlotWithName
import expo.modules.ui.resolveFontFamily
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

// A thumb's arc starts sideways: at the usual slop the pager took it, and the
// list under it ignored the whole drag.
private const val PAGER_SLOP = 2

data class SearchTextEvent(@Field val text: String = "") : Record

data class PageChangeEvent(
  @Field val index: Int = 0,
  @Field val eventCount: Int = 0
) : Record

data class TopAppBarSearch(
  @Field val placeholder: String = "Search",
  @Field val text: String = "",
  // A search that submits starts over: its text lives here, not in JS.
  @Field val clearOnSubmit: Boolean = false
) : Record

data class TopAppBarTab(
  @Field val title: String = "",
  @Field val count: Int? = null
) : Record

data class TopAppBarProps(
  val title: String? = null,
  val search: TopAppBarSearch? = null,
  val containerColor: android.graphics.Color? = null,
  /** "pinned" or "enterAlways", after M3's TopAppBarDefaults scroll behaviors. */
  val scrollBehavior: String = "pinned",
  val tabs: List<TopAppBarTab> = emptyList(),
  val page: Int = 0,
  /** The page changes `page` takes into account; null while JS applies one. */
  val mostRecentEventCount: Int? = 0,
  val tabsEdgePadding: Double = 52.0,
  val topInset: Double = 0.0,
  val startInset: Double = 0.0,
  val endInset: Double = 0.0,
  val fontFamily: String? = null,
  val tabFontFamily: String? = null,
  val modifiers: ModifierList = emptyList()
) : ComposeProps

/**
 * M3 app bar, in the content's own tree so that with `enterAlways` the bar and
 * tabs leave together as the content scrolls down.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FunctionalComposableScope.TopAppBarContent(
  props: TopAppBarProps,
  onSearchTextChange: (SearchTextEvent) -> Unit,
  onSearchSubmit: (SearchTextEvent) -> Unit,
  onPageChange: (PageChangeEvent) -> Unit
) {
  val font = appContext.reactContext?.let { resolveFontFamily(props.fontFamily, it) }
  val tabFont = appContext.reactContext?.let { resolveFontFamily(props.tabFontFamily, it) }

  // Children that aren't slots are the content, by index. view.size is no
  // snapshot state; mirror it, or the pager crashes on a page it never knew.
  fun contentIndexes() = (0 until view.size).filter {
    !isSlotView(view.getChildAt(it) as ExpoComposeView<*>)
  }
  val content = remember { mutableStateOf(contentIndexes()) }
  DisposableEffect(view) {
    view.setOnHierarchyChangeListener(object : ViewGroup.OnHierarchyChangeListener {
      override fun onChildViewAdded(parent: View?, child: View?) {
        content.value = contentIndexes()
      }
      override fun onChildViewRemoved(parent: View?, child: View?) {
        content.value = contentIndexes()
      }
    })
    content.value = contentIndexes()
    onDispose { view.setOnHierarchyChangeListener(null) }
  }
  val pages = content.value

  val enterAlways = props.scrollBehavior == "enterAlways"
  // No snap: the content sits under the bar, so a bar springing back undid
  // every drag shorter than half its height.
  val behavior = TopAppBarDefaults.enterAlwaysScrollBehavior(snapAnimationSpec = null)
  val scrolled = enterAlways && behavior.state.overlappedFraction > 0.01f
  val scrolledColor = MaterialTheme.colorScheme.surfaceContainer
  val base = props.containerColor.composeOrNull ?: MaterialTheme.colorScheme.surface
  // Transparent is clear black: fading from it to a light fill passes through gray,
  // a flash. Clear means the scrolled tone at no alpha, so only alpha moves.
  val target = (if (scrolled) scrolledColor else base).let { if (it.alpha == 0f) scrolledColor.copy(alpha = 0f) else it }
  val color by animateColorAsState(target)

  val hasTabs = props.tabs.isNotEmpty()
  val pagerState = rememberPagerState(initialPage = props.page.coerceAtLeast(0)) { pages.size }
  val scope = rememberCoroutineScope()

  // JS moved the page (a deep link, the back stack): follow it, once it knows
  // our own changes: chasing an old `page` bounced between two pages forever.
  var eventCount by remember { mutableIntStateOf(0) }
  var following by remember { mutableStateOf<Job?>(null) }
  fun knows(props: TopAppBarProps) = props.mostRecentEventCount.let { it != null && it >= eventCount }
  LaunchedEffect(props.page, props.mostRecentEventCount, pages.size) {
    if (!knows(props)) return@LaunchedEffect
    // A scroll on its way elsewhere still reads as settled on the page it left.
    val moved = pagerState.settledPage != props.page || following?.isActive == true
    if (hasTabs && props.page in pages.indices && moved) {
      // Not in the effect: a new count restarts it, leaving the pager mid-page.
      following = scope.launch { pagerState.animateScrollToPage(props.page) }
    }
  }
  val current by rememberUpdatedState(props)
  LaunchedEffect(pagerState) {
    snapshotFlow { pagerState.settledPage }
      .drop(1)
      .collect {
        // The new page may sit anywhere: show the bar again, unscrolled.
        behavior.state.heightOffset = 0f
        behavior.state.contentOffset = 0f
        // JS asked for this page: reporting it would end select mode.
        val asked = it == current.page && knows(current)
        if (!asked) onPageChange(PageChangeEvent(it, ++eventCount))
      }
  }

  val modifier = ModifierRegistry.applyModifiers(props.modifiers, appContext, composableScope, globalEventDispatcher)
  Box(if (enterAlways) modifier.nestedScroll(behavior.nestedScrollConnection) else modifier) {
    Column(Modifier.padding(top = props.topInset.dp).let { if (pages.isEmpty()) it else it.fillMaxSize() }) {
      Box(
        Modifier
          .clipToBounds()
          .layout { measurable, constraints ->
            val placeable = measurable.measure(constraints)
            if (!enterAlways) return@layout layout(placeable.width, placeable.height) { placeable.place(0, 0) }
            val limit = -placeable.height.toFloat()
            if (behavior.state.heightOffsetLimit != limit) behavior.state.heightOffsetLimit = limit
            val offset = behavior.state.heightOffset.roundToInt()
            layout(placeable.width, (placeable.height + offset).coerceAtLeast(0)) { placeable.place(0, offset) }
          }
          .background(color)
      ) {
        Column {
          // A filled bar takes the next container role: one step apart, the field blends in.
          val filled = target.alpha > 0f && target != MaterialTheme.colorScheme.surface
          Box(Modifier.padding(start = props.startInset.dp, end = props.endInset.dp)) {
            Bar(props, font, filled, onSearchTextChange, onSearchSubmit)
          }
          if (hasTabs) {
            PrimaryScrollableTabRow(
              selectedTabIndex = pagerState.currentPage.coerceIn(0, props.tabs.lastIndex),
              edgePadding = props.tabsEdgePadding.dp,
              containerColor = Color.Transparent
            ) {
              props.tabs.forEachIndexed { index, tab ->
                Tab(
                  selected = pagerState.currentPage == index,
                  onClick = { scope.launch { pagerState.animateScrollToPage(index) } },
                  // One stop with its count ("Reading, 76"), selected or not.
                  modifier = Modifier.semantics {
                    contentDescription = listOfNotNull(tab.title, tab.count).joinToString(", ")
                  },
                  text = {
                    Row(
                      horizontalArrangement = Arrangement.spacedBy(8.dp),
                      verticalAlignment = Alignment.CenterVertically,
                      modifier = Modifier.clearAndSetSemantics {}
                    ) {
                      Text(tab.title, fontFamily = tabFont)
                      tab.count?.let {
                        // A tally, not an alert: secondary tones, not Badge's error red.
                        Badge(
                          containerColor = MaterialTheme.colorScheme.secondaryContainer,
                          contentColor = MaterialTheme.colorScheme.onSecondaryContainer
                        ) { Text(it.toString(), fontFamily = tabFont) }
                      }
                    }
                  }
                )
              }
            }
          }
        }
      }
      if (pages.isNotEmpty()) {
        Box(Modifier.weight(1f).clipToBounds()) {
          if (hasTabs) {
            val touch = LocalViewConfiguration.current
            val pagerTouch = remember(touch) {
              object : ViewConfiguration by touch {
                override val touchSlop get() = touch.touchSlop * PAGER_SLOP
              }
            }
            CompositionLocalProvider(LocalViewConfiguration provides pagerTouch) {
              HorizontalPager(state = pagerState) { index ->
                CompositionLocalProvider(LocalViewConfiguration provides touch) {
                  Child(UIComposableScope(), pages[index])
                }
              }
            }
          } else {
            pages.forEach { Child(UIComposableScope(), it) }
          }
        }
      }
    }
    // Drawn last, over anything that scrolls up there: the status bar stays
    // put in the bar's color. The inset comes from JS; this Host gets none.
    Spacer(Modifier.fillMaxWidth().height(props.topInset.dp).background(color))
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun FunctionalComposableScope.Bar(
  props: TopAppBarProps,
  font: androidx.compose.ui.text.font.FontFamily?,
  filled: Boolean,
  onSearchTextChange: (SearchTextEvent) -> Unit,
  onSearchSubmit: (SearchTextEvent) -> Unit
) {
  val hasSlot = { name: String ->
    (0 until view.size).any { isSlotWithName(view.getChildAt(it) as ExpoComposeView<*>, name) }
  }
  val navigationIcon: @Composable () -> Unit = {
    Children(UIComposableScope(), filter = { isSlotWithName(it, "navigationIcon") })
  }
  val actions: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit = {
    Children(UIComposableScope(rowScope = this), filter = { isSlotWithName(it, "actions") })
  }
  val search = props.search

  if (search == null) {
    TopAppBar(
      // A title slot (a screen's own title, in Compose) wins over `title`.
      title = {
        if (hasSlot("title")) {
          Children(UIComposableScope(), filter = { isSlotWithName(it, "title") })
        } else {
          props.title?.let { Text(it, fontFamily = font, maxLines = 1, overflow = TextOverflow.Ellipsis) }
        }
      },
      navigationIcon = navigationIcon,
      actions = actions,
      windowInsets = WindowInsets(0),
      colors = TopAppBarDefaults.topAppBarColors(
        containerColor = Color.Transparent,
        scrolledContainerColor = Color.Transparent
      )
    )
    return
  }

  val field = rememberTextFieldState(search.text)
  // The field's own until the screen sets another, as a new search does.
  LaunchedEffect(search.text) {
    if (field.text.toString() != search.text) field.setTextAndPlaceCursorAtEnd(search.text)
  }
  // No expanded search view: the field filters what's on screen in place.
  val searchState = rememberSearchBarState()
  val focus = LocalFocusManager.current
  val interaction = remember { MutableInteractionSource() }
  val focused by interaction.collectIsFocusedAsState()
  // Back to the screen's text: empty on Home, the search on its results.
  val close = { field.setTextAndPlaceCursorAtEnd(search.text); focus.clearFocus() }
  LaunchedEffect(field) {
    snapshotFlow { field.text.toString() }
      .drop(1)
      .collect { onSearchTextChange(SearchTextEvent(it)) }
  }
  // AppBarWithSearch's layout without it: its collapsed bar wraps the field in
  // DisableSoftKeyboard, leaving typing to an expanded search view we don't have.
  Row(verticalAlignment = Alignment.CenterVertically) {
    // M3 Expressive: focused, the field's back stands alone, and the field
    // widens into the room the bar's back leaves.
    if (hasSlot("navigationIcon")) {
      AnimatedVisibility(
        visible = !focused,
        enter = fadeIn() + expandHorizontally(),
        exit = fadeOut() + shrinkHorizontally()
      ) {
        Box(Modifier.padding(start = 4.dp)) {
          CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onSurface, content = navigationIcon)
        }
      }
    }
    Surface(
      modifier = Modifier.weight(1f).padding(horizontal = 8.dp, vertical = 4.dp),
      shape = SearchBarDefaults.inputFieldShape,
      color = if (filled) MaterialTheme.colorScheme.surfaceContainerHighest else SearchBarDefaults.colors().containerColor
    ) {
      SearchBarDefaults.InputField(
        textFieldState = field,
        searchBarState = searchState,
        onSearch = {
          onSearchSubmit(SearchTextEvent(it))
          if (search.clearOnSubmit) field.clearText()
          focus.clearFocus()
        },
        placeholder = { Text(search.placeholder, fontFamily = font, maxLines = 1) },
        // Focused, back returns the bar to how it was: empty and unfocused.
        leadingIcon = {
          if (focused) {
            IconButton(onClick = close) {
              Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Close search")
            }
          } else {
            Icon(Icons.Default.Search, contentDescription = null)
          }
        },
        interactionSource = interaction,
        // The system back reaches the focused field first: it closes it here
        // rather than leave the screen.
        modifier = Modifier.onPreviewKeyEvent {
          if (it.key != Key.Back || !focused) return@onPreviewKeyEvent false
          if (it.type == KeyEventType.KeyUp) close()
          true
        },
        trailingIcon = if (field.text.isEmpty()) null else {
          {
            IconButton(onClick = { field.clearText() }) {
              Icon(Icons.Default.Close, contentDescription = "Clear search")
            }
          }
        }
      )
    }
    // Focused, the actions step aside too and the field takes the whole row.
    if (hasSlot("actions")) {
      AnimatedVisibility(
        visible = !focused,
        enter = fadeIn() + expandHorizontally(),
        exit = fadeOut() + shrinkHorizontally()
      ) {
        Row(Modifier.padding(end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
          CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onSurfaceVariant) { actions() }
        }
      }
    }
  }
}
