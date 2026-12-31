package com.anipoex.ui.reader

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.MutableTransitionState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.animateScrollBy
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isShiftPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigationevent.NavigationEventInfo
import androidx.navigationevent.compose.NavigationBackHandler
import androidx.navigationevent.compose.rememberNavigationEventState
import com.anipoex.shared.reader.Reader
import com.anipoex.shared.reader.ReaderState
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_back
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.Message
import com.anipoex.ui.shell.rememberTouchExploration
import kotlinx.coroutines.launch

/** The open chapter over the whole window; [shell] waits under it as it was. */
@Composable
internal fun ReaderLayer(reader: Reader, shell: @Composable () -> Unit) {
  val state by reader.state.collectAsState()
  // Still drawn while it leaves.
  var last by remember { mutableStateOf(state) }
  state?.let { last = it }
  val shown = remember { MutableTransitionState(state != null) }
  shown.targetState = state != null
  val covered = shown.isIdle && shown.currentState
  Box(
    (if (covered) Modifier.clearAndSetSemantics {} else Modifier)
      .focusProperties { canFocus = state == null }
      .layout { measurable, constraints ->
        val content = measurable.measure(constraints)
        layout(content.width, content.height) { if (!covered) content.place(0, 0) }
      }
  ) {
    shell()
  }
  AnimatedVisibility(
    shown,
    enter = fadeIn() + slideInVertically { it / 12 },
    exit = fadeOut() + slideOutVertically { it / 12 },
  ) {
    last?.let { ReaderScreen(reader, it) }
  }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun ReaderScreen(reader: Reader, state: ReaderState) {
  NavigationBackHandler(rememberNavigationEventState(NavigationEventInfo.None), onBackCompleted = reader::close)
  val scope = rememberCoroutineScope()
  Surface(Modifier.fillMaxSize()) {
    key(state.visit) {
      // The source can list another number of them when asked again.
      if (state.pages > 0) key(state.pages) { Pages(reader, state) }
      else
        // A surface would stretch the bar over all of it.
        Box {
          val problem = state.problem
          if (problem == null) Box(Modifier.fillMaxSize(), Alignment.Center) { LoadingIndicator() }
          else Message("Couldn't load this chapter", problem, "Retry" to { scope.launch { reader.reload() } })
          Bar(state, reader::close)
        }
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun Bar(state: ReaderState, onBack: () -> Unit) =
  TopAppBar(
    { Text(state.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
    { Text(state.name, maxLines = 1, overflow = TextOverflow.Ellipsis) },
    navigationIcon = { Action(Res.drawable.arrow_back, "Back", onBack) },
  )

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Pages(reader: Reader, state: ReaderState) {
  val strip = rememberStrip(reader, state.pages)
  val scope = rememberCoroutineScope()
  val focus = remember { FocusRequester() }
  LaunchedEffect(Unit) { focus.requestFocus() }
  val density = LocalDensity.current
  // Hidden, the bar would take the way back from who explores by touch.
  val hideAfter = if (rememberTouchExploration()) Float.POSITIVE_INFINITY else with(density) { HIDE_AFTER.toPx() }
  LaunchedEffect(strip, hideAfter) { strip.follow(hideAfter, reader::scrolled) }
  LaunchedEffect(strip) { strip.end(reader::ended) }
  val insets = WindowInsets.safeDrawing.asPaddingValues()
  Box(
    Modifier.fillMaxSize()
      .onKeyEvent { event ->
        val step = with(density) { STEP.toPx() }
        val move = if (event.type == KeyEventType.KeyDown) strip.keyed(event, step) else null
        if (move != null) scope.launch { move.press(strip.list) }
        move != null
      }
      .focusRequester(focus)
      .focusable()
  ) {
    val under = insets.calculateTopPadding() + TopAppBarDefaults.TopAppBarExpandedHeight
    PageStrip(strip, state, reader, under) {
      Box(Modifier.navigationBarsPadding()) { ChapterEnd(state, reader) }
    }
    AnimatedVisibility(strip.controls, enter = slideInVertically { -it }, exit = slideOutVertically { -it }) {
      Bar(state, reader::close)
    }
    AnimatedVisibility(
      strip.controls,
      Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 24.dp),
      enter = fadeIn(),
      exit = fadeOut(),
    ) {
      Surface(shape = CircleShape, color = MaterialTheme.colorScheme.surfaceContainerHigh, shadowElevation = 3.dp) {
        Text(
          "${strip.page} / ${state.pages}",
          Modifier.padding(16.dp, 6.dp).semantics { contentDescription = "Page ${strip.page} of ${state.pages}" },
          style = MaterialTheme.typography.labelMedium,
        )
      }
    }
  }
}

/** An arrow's. */
private val STEP = 100.dp

/** Down by some pixels, or to an item. */
private class Move(val by: Float = 0f, val to: Int? = null) {
  suspend fun press(list: LazyListState) = if (to != null) list.scrollToItem(to) else { list.animateScrollBy(by); Unit }
}

/** What the key does; null for one that isn't the strip's. */
private fun StripState.keyed(event: KeyEvent, step: Float): Move? {
  // Some of the last lines stay on screen.
  val most = list.layoutInfo.viewportSize.height * 0.85f
  return when (event.key) {
    Key.DirectionDown -> Move(step / zoom.scale)
    Key.DirectionUp -> Move(-step / zoom.scale)
    Key.PageDown -> Move(most)
    Key.PageUp -> Move(-most)
    Key.Spacebar -> Move(if (event.isShiftPressed) -most else most)
    Key.MoveHome -> Move(to = 0)
    Key.MoveEnd -> Move(to = list.layoutInfo.totalItemsCount - 1)
    else -> null
  }
}
