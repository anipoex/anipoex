package com.anipoex.ui.shell

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.snap
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.coerceIn
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max
import androidx.navigationevent.NavigationEventInfo
import androidx.navigationevent.compose.NavigationBackHandler
import androidx.navigationevent.compose.rememberNavigationEventState
import com.anipoex.shared.layout.DETAIL_MIN
import com.anipoex.shared.layout.LIBRARY_MIN
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.layout.Shown

private val DividerWidth = 24.dp

@Composable
internal fun MangaPanes(
  panes: Panes,
  onChange: (Panes) -> Unit,
  library: @Composable (onChange: (Panes) -> Unit) -> Unit,
  detail: @Composable (manga: Int?, onChange: (Panes) -> Unit) -> Unit,
) {
  // Only buttons animate: a drag or a window resize has to follow the pointer.
  var settling by remember { mutableStateOf(false) }
  val settle = { next: Panes ->
    settling = true
    onChange(next)
  }
  val moving by
    animateDpAsState(
      panes.x.dp,
      if (settling) MaterialTheme.motionScheme.defaultSpatialSpec() else snap(),
      finishedListener = { settling = false },
    )
  // `snap` comes a frame late, enough for a narrowed window to drop its page.
  val x = if (settling) moving else panes.x.dp

  NavigationBackHandler(
    rememberNavigationEventState(NavigationEventInfo.None),
    isBackEnabled = panes.x == 0,
    onBackCompleted = { settle(panes.back()) },
  )

  val width = panes.width.dp
  val divider = if (panes.fits) DividerWidth else 0.dp
  val start = (x - divider / 2).coerceIn(0.dp, max(0.dp, width - divider))
  // The detail can take the whole width: the library comes back as it was.
  val kept = rememberSaveableStateHolder()
  // Going back on a phone clears the manga while its page still slides away.
  var last by remember { mutableStateOf(panes.manga) }
  if (panes.manga != null) last = panes.manga

  Box(Modifier.fillMaxSize()) {
    Pane(0.dp, start, if (panes.fits) LIBRARY_MIN.dp else width) {
      Panel(!panes.compact, last = !panes.fits) { kept.SaveableStateProvider("library") { library(settle) } }
    }
    Pane(start + divider, width - start - divider, if (panes.fits) DETAIL_MIN.dp else width) {
      Panel(!panes.compact) { detail(panes.manga ?: last.takeIf { panes.x == panes.width }, settle) }
    }
    if (panes.fits) {
      PaneDivider(panes, onChange, settle, Modifier.offset(x = start).width(DividerWidth).fillMaxHeight())
    }
  }
}

/** [manga] alone over a page that isn't the library. */
@Composable
internal fun MangaOver(
  manga: Int,
  compact: Boolean,
  onOpen: (Int?) -> Unit,
  detail: @Composable (Panes, manga: Int, onChange: (Panes) -> Unit) -> Unit,
) {
  BoxWithConstraints {
    val panes = Panes(maxWidth.value.toInt(), compact, manga, Shown.Detail)
    detail(panes, manga) { next -> onOpen(next.manga.takeIf { it != manga }) }
  }
}

/** Below [min] the content keeps its width and is cut off, instead of squeezing. */
@Composable
private fun Pane(start: Dp, width: Dp, min: Dp, content: @Composable () -> Unit) {
  if (width <= 0.dp) return
  Box(Modifier.offset(x = start).width(width).fillMaxHeight().clipToBounds()) {
    Box(Modifier.wrapContentWidth(Alignment.Start, unbounded = true).width(max(width, min))) { content() }
  }
}
