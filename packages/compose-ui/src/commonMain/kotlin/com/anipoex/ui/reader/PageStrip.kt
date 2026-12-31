package com.anipoex.ui.reader

import androidx.compose.animation.core.animate
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.rememberScrollable2DState
import androidx.compose.foundation.gestures.scrollable2D
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListItemInfo
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.layout.LazyLayoutCacheWindow
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.mutableStateSetOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.input.pointer.PointerInputScope
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.isCtrlPressed
import androidx.compose.ui.input.pointer.isMetaPressed
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.layout
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.anipoex.shared.reader.Reader
import com.anipoex.shared.reader.ReaderState
import com.anipoex.shared.reader.Spot
import com.anipoex.shared.reader.nextScale
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.exp
import kotlin.math.roundToInt
import kotlinx.coroutines.launch

/** Beyond this the pages stop growing with the window. */
private val COLUMN = 800.dp

/** How far down hides the controls. */
internal val HIDE_AFTER = 80.dp

/** The part of a page worth having drawn, 0 to 1 of its height, and how wide it is on screen. */
internal data class Near(val from: Float, val to: Float, val width: Int)

private class Laid(val offset: Int, val size: Int)

/** The pages of one chapter as they lie on the screen; after them, its end. */
internal class StripState(val list: LazyListState, start: Spot, private val pages: Int) {
  /** The images' own, once read. */
  val sizes = mutableStateMapOf<Int, IntSize>()
  val failed = mutableStateSetOf<Int>()
  val zoom = Zoom()

  /** The first on screen, from 1. */
  var page by mutableIntStateOf(start.page)
    private set

  /** Whether the bar and the count show. */
  var controls by mutableStateOf(true)

  /** The pages' width in pixels. */
  var column by mutableIntStateOf(0)

  private var spot = start
  private var down = 0f

  /** Null while its size or the screen's isn't known. */
  fun near(index: Int): Near? {
    val height = height(index)?.takeIf { it > 0 } ?: return null
    val info = list.layoutInfo
    val screen = info.viewportSize.height
    if (screen == 0) return null
    val top =
      info.visibleItemsInfo.find { it.index == index }?.offset
        // Kept ready above or below the screen.
        ?: if (index < list.firstVisibleItemIndex) info.viewportStartOffset - height else info.viewportEndOffset
    return Near(
      ((info.viewportStartOffset - screen - top) / height.toFloat()).coerceIn(0f, 1f),
      ((info.viewportEndOffset + screen - top) / height.toFloat()).coerceIn(0f, 1f),
      column,
    )
  }

  private fun height(index: Int) = sizes[index]?.let { (column * it.height / it.width.toFloat()).roundToInt() }

  fun toggle() {
    down = 0f
    controls = !controls
  }

  /** Moves the strip by the screen's pixels, and says how many of them it could. */
  fun scroll(by: Float) = list.dispatchRawDelta(by / zoom.scale) * zoom.scale

  fun zoom(factor: Float, focus: Offset) {
    list.dispatchRawDelta(zoom.by(factor, focus))
  }

  /** Keeps the place on its page while heights change under it, and tells every move of the user's. */
  suspend fun follow(hideAfter: Float, onSpot: (Spot) -> Unit) {
    // Copied: the list changes its own in place.
    var last = emptyMap<Int, Laid>()
    // It is being put in its place, until something else moves it.
    var settling = true
    var asked = false
    snapshotFlow { list.layoutInfo }
      .collect { info ->
        val shown = info.visibleItemsInfo
        val first = shown.firstOrNull { it.offset + it.size > 0 } ?: return@collect
        val now = shown.associate { it.index to Laid(it.offset, it.size) }
        val both = now.keys intersect last.keys
        // One below leaves the place alone, and correcting it would stop a fling.
        val grew = both.any { it < spot.page && now.getValue(it).size != last.getValue(it).size }
        val moved = both.firstOrNull()?.let { last.getValue(it).offset - now.getValue(it).offset }
        val held = shown.find { it.index == spot.page - 1 }
        if (last.isEmpty() || grew && held != null) settling = true
        else if (!asked && !grew && moved != 0) settling = false
        asked = false
        last = now
        if (settling) {
          val offset = (spot.offset * (held?.size ?: 0)).roundToInt()
          // A strip still too short for it gets there as it grows.
          if (held == null || held.offset != -offset && (grew || list.canScrollForward)) {
            asked = true
            list.requestScrollToItem(spot.page - 1, offset)
          }
        } else {
          spot =
            if (first.index == pages) Spot(pages, 1.0)
            else Spot(first.index + 1, (-first.offset / first.size.toDouble()).coerceAtLeast(0.0))
          page = spot.page
          onSpot(spot)
          if (moved != null) hide(moved, hideAfter)
          if (!list.canScrollBackward) controls = true
        }
      }
  }

  /** Apart: an image that comes with the shape held for it moves nothing. */
  suspend fun end(onEnd: () -> Unit) =
    snapshotFlow { list.layoutInfo to list.layoutInfo.visibleItemsInfo.atEnd() }.collect { if (it.second) onEnd() }

  /** Not with a page still waiting for its image, which can be shorter than it, nor with none to read. */
  private fun List<LazyListItemInfo>.atEnd() =
    lastOrNull()?.index == pages && sizes.isNotEmpty() && all { it.index == pages || it.index in failed || it.isDrawn() }

  private fun LazyListItemInfo.isDrawn() = height(index)?.let { abs(it - size) <= 1 } == true

  private fun hide(by: Int, hideAfter: Float) {
    down = if (by < 0) 0f else down + by
    if (down > hideAfter) controls = false
  }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun rememberStrip(reader: Reader, pages: Int): StripState {
  // The images of what is about to show are read before it does.
  val start = remember { reader.spot }
  val list = rememberLazyListState(remember { LazyLayoutCacheWindow(1f, 0.5f) }, start.page - 1)
  return remember(list) { StripState(list, start, pages) }
}

/** [top] is what the bar covers of the first page. */
@Composable
internal fun PageStrip(strip: StripState, state: ReaderState, reader: Reader, top: Dp, end: @Composable () -> Unit) {
  val zoom = strip.zoom
  val scope = rememberCoroutineScope()
  val closer by remember(zoom) { derivedStateOf { zoom.scale > 1 } }
  Box(
    Modifier.fillMaxSize()
      .clipToBounds()
      .pointerInput(strip) { pinches(strip) }
      .pointerInput(strip) {
        detectTapGestures(
          onDoubleTap = { at ->
            scope.launch {
              animate(zoom.scale, nextScale(zoom.scale.toDouble()).toFloat(), animationSpec = tween(200)) { scale, _ ->
                strip.zoom(scale / zoom.scale, at)
              }
            }
          },
          onTap = { strip.toggle() },
        )
      }
      // The list only goes up and down.
      .scrollable2D(rememberScrollable2DState { Offset(zoom.pan(it.x), -strip.scroll(-it.y)) }, closer)
  ) {
    LazyColumn(
      Modifier.layout { measurable, constraints ->
        val (width, height) = constraints.maxWidth to constraints.maxHeight
        zoom.width = width
        strip.column = minOf(width, COLUMN.roundToPx())
        val tall = ceil(height / zoom.scale).toInt()
        val content = measurable.measure(constraints.copy(minWidth = width, minHeight = tall, maxHeight = tall))
        layout(width, height) {
          content.placeWithLayer(0, 0) {
            transformOrigin = TransformOrigin(0f, 0f)
            scaleX = zoom.scale
            scaleY = zoom.scale
            translationX = zoom.x
          }
        }
      },
      strip.list,
      PaddingValues(top = top),
      userScrollEnabled = !closer,
    ) {
      items(state.pages, { it }, { "page" }) { Column { PageView(it, state.list, reader, strip) } }
      item("end", "end") { Column(end) }
    }
  }
}

@Composable
private fun Column(content: @Composable () -> Unit) =
  Box(Modifier.fillMaxWidth(), Alignment.TopCenter) { Box(Modifier.widthIn(max = COLUMN).fillMaxWidth()) { content() } }

/** Two fingers, or the wheel with Ctrl, which is also how a trackpad's pinch comes. */
private suspend fun PointerInputScope.pinches(strip: StripState) =
  awaitPointerEventScope {
    while (true) {
      val event = awaitPointerEvent(PointerEventPass.Initial)
      if (event.type == PointerEventType.Scroll) {
        if (!event.keyboardModifiers.run { isCtrlPressed || isMetaPressed }) continue
        val change = event.changes.first()
        strip.zoom(exp(-change.scrollDelta.y.coerceIn(-1f, 1f) / 4), change.position)
      } else {
        if (event.changes.count { it.pressed && it.previousPressed } < 2) continue
        val moved = event.calculatePan()
        strip.zoom(event.calculateZoom(), event.calculateCentroid())
        strip.zoom.pan(moved.x)
        strip.scroll(-moved.y)
      }
      event.changes.forEach { it.consume() }
    }
  }
