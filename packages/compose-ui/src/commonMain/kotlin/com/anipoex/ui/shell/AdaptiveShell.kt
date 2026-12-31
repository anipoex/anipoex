package com.anipoex.ui.shell

import androidx.compose.animation.core.animate
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.BottomAppBarDefaults
import androidx.compose.material3.BottomAppBarState
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ShortNavigationBar
import androidx.compose.material3.ShortNavigationBarItem
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.WideNavigationRail
import androidx.compose.material3.WideNavigationRailDefaults
import androidx.compose.material3.WideNavigationRailItem
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.layout.layout
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.layout.SavedPanes
import com.anipoex.shared.layout.Shown
import com.anipoex.shared.layout.isCompact
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.book_2
import com.anipoex.ui.resources.book_2_filled
import com.anipoex.ui.resources.extension
import com.anipoex.ui.resources.extension_filled
import com.anipoex.ui.resources.home
import com.anipoex.ui.resources.home_filled
import com.anipoex.ui.resources.settings
import com.anipoex.ui.resources.settings_filled
import kotlin.math.roundToInt
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.drop
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

internal enum class Destination(val icon: DrawableResource, val selectedIcon: DrawableResource) {
  Home(Res.drawable.home, Res.drawable.home_filled),
  Manga(Res.drawable.book_2, Res.drawable.book_2_filled),
  Extensions(Res.drawable.extension, Res.drawable.extension_filled),
  Settings(Res.drawable.settings, Res.drawable.settings_filled),
}

private val PanesSaver =
  listSaver<Panes, Any?>(
    save = { listOf(it.manga, it.shown.name, it.library) },
    restore = { (manga, shown, library) ->
      Panes(0, manga = manga as Int?, shown = Shown.valueOf(shown as String), library = library as Int?)
    },
  )

@OptIn(ExperimentalMaterial3Api::class, ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun AdaptiveShell(
  savedPanes: SavedPanes,
  destination: Destination,
  onDestination: (Destination) -> Unit,
  /** What each tab has for the user, and how it is read out. */
  badges: (Destination) -> Pair<Int, String>?,
  /** The library's floating toolbar takes the bar's place. */
  selecting: Boolean,
  signedIn: Boolean,
  /** The open tab was pressed once more. */
  onAgain: () -> Unit,
  library: @Composable (Panes, onChange: (Panes) -> Unit) -> Unit,
  detail: @Composable (Panes, manga: Int?, onChange: (Panes) -> Unit) -> Unit,
  /** Its own open manga is apart from the library's. */
  home: @Composable (compact: Boolean, manga: Int?, onOpen: (Int?) -> Unit) -> Unit,
  extensions: @Composable () -> Unit,
  settings: @Composable (compact: Boolean, manga: Int?, onOpen: (Int?) -> Unit) -> Unit,
) {
  val select = { next: Destination -> if (next == destination) onAgain() else onDestination(next) }

  BoxWithConstraints(Modifier.fillMaxSize()) {
    val rail = maxWidth >= 600.dp
    val compact = isCompact(maxWidth.value.toInt(), maxHeight.value.toInt())
    val landscape = maxWidth > maxHeight
    var chosen by
      rememberSaveable(stateSaver = PanesSaver) {
        mutableStateOf(savedPanes.read() ?: Panes(0, shown = if (landscape) Shown.Both else Shown.Library))
      }
    LaunchedEffect(savedPanes) {
      snapshotFlow { chosen.shown to chosen.library }
        .drop(1)
        .collectLatest {
          delay(300)
          savedPanes.write(chosen)
        }
    }
    LaunchedEffect(signedIn) { if (!signedIn) chosen = chosen.closed() }
    val kept = rememberSaveableStateHolder()

    val exploring = rememberTouchExploration()
    val scroll = BottomAppBarDefaults.exitAlwaysScrollBehavior(canScroll = { !selecting && !exploring })
    val offset = scroll.state
    val away = animateFloatAsState(if (selecting) 1f else 0f, MaterialTheme.motionScheme.defaultEffectsSpec())
    val bar = remember(offset) { BarSpace { (offset.heightOffset - offset.heightOffsetLimit) * (1 - away.value) } }
    var found by rememberSaveable { mutableStateOf<Int?>(null) }
    var fromSettings by rememberSaveable { mutableStateOf<Int?>(null) }
    LaunchedEffect(destination, chosen.manga, found, fromSettings, selecting, exploring) {
      if (!selecting) animate(offset.heightOffset, 0f) { value, _ -> offset.heightOffset = value }
    }

    // The page keeps its place in the tree, and its state, when the bar becomes a rail.
    Row(if (compact) Modifier else Modifier.background(MaterialTheme.colorScheme.surfaceContainer)) {
      if (rail) Rail(destination, badges, select)
      Box(Modifier.weight(1f)) {
        // Before the page, which is measured with what the bar leaves it.
        if (!rail)
          Bar(
            destination,
            badges,
            Modifier.align(Alignment.BottomCenter)
              .focusProperties { canFocus = !selecting }
              .onFocusChanged { if (it.hasFocus) offset.heightOffset = 0f }
              .clipToBounds()
              .layout { measurable, constraints ->
                val content = measurable.measure(constraints)
                offset.heightOffsetLimit = -content.height.toFloat()
                layout(content.width, bar.height) { content.place(0, 0) }
              },
            select,
          )
        BoxWithConstraints(
          if (rail) Modifier.fillMaxSize().consumeWindowInsets(WindowInsets.safeDrawing.only(WindowInsetsSides.Start))
          else Modifier.fillMaxSize().nestedScroll(remember(offset) { Leftover(offset) }).nestedScroll(scroll.nestedScrollConnection)
        ) {
          val panes = chosen.resized(maxWidth.value.toInt(), compact)
          Box(if (rail) Modifier else Modifier.above(bar)) {
            kept.SaveableStateProvider(destination) {
              when (destination) {
                Destination.Manga ->
                  MangaPanes(panes, { chosen = it }, { library(panes, it) }) { manga, onChange ->
                    detail(panes, manga, onChange)
                  }
                Destination.Extensions -> Panel(!compact) { extensions() }
                Destination.Settings -> Panel(!compact) { settings(compact, fromSettings) { fromSettings = it } }
                Destination.Home -> Panel(!compact) { home(compact, found) { found = it } }
              }
            }
          }
        }
      }
    }
  }
}

/** What the bar still covers of the bottom, the system's own bar included. */
private class BarSpace(private val shown: () -> Float) : WindowInsets {
  val height
    get() = shown().roundToInt().coerceAtLeast(0)

  override fun getLeft(density: Density, layoutDirection: LayoutDirection) = 0
  override fun getTop(density: Density) = 0
  override fun getRight(density: Density, layoutDirection: LayoutDirection) = 0
  override fun getBottom(density: Density) = height
}

/** Read as it lays out: the page isn't composed again for every pixel. */
private fun Modifier.above(bar: BarSpace) =
  layout { measurable, constraints ->
      val height = (constraints.maxHeight - bar.height).coerceAtLeast(0)
      val page = measurable.measure(constraints.copy(minHeight = 0, maxHeight = height))
      layout(page.width, page.height) { page.place(0, 0) }
    }
    .consumeWindowInsets(bar)

/** A page with nothing left to scroll must still bring the bar back. */
@OptIn(ExperimentalMaterial3Api::class)
private class Leftover(private val bar: BottomAppBarState) : NestedScrollConnection {
  override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset {
    if (available.y > 0) bar.heightOffset += available.y
    return Offset.Zero
  }
}

/** On a wide window the page sits on the tinted background, as a lighter card; [last] at the window's edge. */
@Composable
internal fun Panel(raised: Boolean, last: Boolean = true, content: @Composable () -> Unit) {
  val sides = if (last) WindowInsetsSides.Horizontal else WindowInsetsSides.Start
  // One place for the page, or a resize would remake it and lose what is being written.
  Surface(
    if (raised)
      Modifier.fillMaxSize()
        .windowInsetsPadding(WindowInsets.safeDrawing.only(sides + WindowInsetsSides.Vertical))
        .padding(top = 8.dp, end = if (last) 16.dp else 0.dp, bottom = 16.dp)
    else Modifier,
    if (raised) MaterialTheme.shapes.extraLarge else RectangleShape,
    content = content,
  )
}

@Composable
private fun Rail(current: Destination, badges: (Destination) -> Pair<Int, String>?, onSelect: (Destination) -> Unit) {
  WideNavigationRail(
    colors = WideNavigationRailDefaults.colors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
    arrangement = Arrangement.Center,
  ) {
    Destination.entries.forEach {
      WideNavigationRailItem(
        selected = it == current,
        onClick = { onSelect(it) },
        icon = { DestinationIcon(it, it == current, badges(it)) },
        label = { Text(it.name) },
        railExpanded = false,
      )
    }
  }
}

@Composable
private fun Bar(
  current: Destination,
  badges: (Destination) -> Pair<Int, String>?,
  modifier: Modifier,
  onSelect: (Destination) -> Unit,
) {
  ShortNavigationBar(modifier) {
    Destination.entries.forEach {
      ShortNavigationBarItem(
        selected = it == current,
        onClick = { onSelect(it) },
        icon = { DestinationIcon(it, it == current, badges(it)) },
        label = { Text(it.name) },
      )
    }
  }
}

@Composable
private fun DestinationIcon(destination: Destination, selected: Boolean, badge: Pair<Int, String>?) {
  val icon = if (selected) destination.selectedIcon else destination.icon
  BadgedBox({
    badge?.let { (count, spoken) -> Badge(Modifier.semantics { contentDescription = spoken }) { Text("$count") } }
  }) {
    Icon(painterResource(icon), contentDescription = null)
  }
}
