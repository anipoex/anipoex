package com.anipoex.ui.shell

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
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
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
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
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.drop
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

private enum class Destination(val icon: DrawableResource, val selectedIcon: DrawableResource) {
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

@Composable
internal fun AdaptiveShell(
  savedPanes: SavedPanes,
  updates: Int,
  /** The open tab was pressed once more. */
  onAgain: () -> Unit,
  library: @Composable (Panes, onChange: (Panes) -> Unit) -> Unit,
  detail: @Composable (Panes, manga: Int?, onChange: (Panes) -> Unit) -> Unit,
  extensions: @Composable () -> Unit,
  settings: @Composable () -> Unit,
) {
  var destination by rememberSaveable { mutableStateOf(Destination.Manga) }
  val select = { next: Destination -> if (next == destination) onAgain() else destination = next }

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
    val kept = rememberSaveableStateHolder()

    // The page keeps its place in the tree, and its state, when the bar becomes a rail.
    Row(if (compact) Modifier else Modifier.background(MaterialTheme.colorScheme.surfaceContainer)) {
      if (rail) Rail(destination, updates, select)
      Column(Modifier.weight(1f)) {
        val used = if (rail) WindowInsetsSides.Start else WindowInsetsSides.Bottom
        BoxWithConstraints(
          Modifier.weight(1f).consumeWindowInsets(WindowInsets.safeDrawing.only(used))
        ) {
          val panes = chosen.resized(maxWidth.value.toInt(), compact)
          kept.SaveableStateProvider(destination) {
            when (destination) {
              Destination.Manga ->
                MangaPanes(panes, { chosen = it }, { library(panes, it) }) { manga, onChange ->
                  detail(panes, manga, onChange)
                }
              Destination.Extensions -> Panel(!compact) { extensions() }
              Destination.Settings -> Panel(!compact) { settings() }
              Destination.Home ->
                Box(Modifier.fillMaxSize(), Alignment.Center) { Text(destination.name) }
            }
          }
        }
        if (!rail) Bar(destination, updates, select)
      }
    }
  }
}

/** On a wide window the page sits on the tinted background, as a lighter card. */
@Composable
internal fun Panel(raised: Boolean, content: @Composable () -> Unit) {
  // One place for the page, or a resize would remake it and lose what is being written.
  Surface(
    if (raised) Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).padding(top = 8.dp, end = 16.dp, bottom = 16.dp)
    else Modifier,
    if (raised) MaterialTheme.shapes.extraLarge else RectangleShape,
    content = content,
  )
}

@Composable
private fun Rail(current: Destination, updates: Int, onSelect: (Destination) -> Unit) {
  WideNavigationRail(colors = WideNavigationRailDefaults.colors(containerColor = MaterialTheme.colorScheme.surfaceContainer)) {
    Destination.entries.forEach {
      WideNavigationRailItem(
        selected = it == current,
        onClick = { onSelect(it) },
        icon = { DestinationIcon(it, it == current, if (it == Destination.Extensions) updates else 0) },
        label = { Text(it.name) },
        railExpanded = false,
      )
    }
  }
}

@Composable
private fun Bar(current: Destination, updates: Int, onSelect: (Destination) -> Unit) {
  ShortNavigationBar {
    Destination.entries.forEach {
      ShortNavigationBarItem(
        selected = it == current,
        onClick = { onSelect(it) },
        icon = { DestinationIcon(it, it == current, if (it == Destination.Extensions) updates else 0) },
        label = { Text(it.name) },
      )
    }
  }
}

@Composable
private fun DestinationIcon(destination: Destination, selected: Boolean, updates: Int) {
  val icon = if (selected) destination.selectedIcon else destination.icon
  BadgedBox({
    val spoken = if (updates == 1) "1 update" else "$updates updates"
    if (updates > 0) Badge(Modifier.semantics { contentDescription = spoken }) { Text("$updates") }
  }) {
    Icon(painterResource(icon), contentDescription = null)
  }
}
