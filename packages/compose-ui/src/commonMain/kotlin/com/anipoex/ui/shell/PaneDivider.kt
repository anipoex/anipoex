package com.anipoex.ui.shell

import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.Orientation
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.draggable
import androidx.compose.foundation.gestures.rememberDraggableState
import androidx.compose.foundation.indication
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.material3.VerticalDragHandle
import androidx.compose.material3.ripple
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.pointer.PointerIcon
import androidx.compose.ui.input.pointer.pointerHoverIcon
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.anipoex.shared.layout.Panes

private const val STEP = 40

internal expect val ResizeIcon: PointerIcon

@Composable
internal fun PaneDivider(panes: Panes, onChange: (Panes) -> Unit, onSettle: (Panes) -> Unit, modifier: Modifier) {
  val interactions = remember { MutableInteractionSource() }
  val density = LocalDensity.current.density
  val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
  // The pointer's own position: the divider sticks at some places on the way.
  var pointer by remember { mutableFloatStateOf(0f) }

  Box(
    modifier
      .pointerHoverIcon(ResizeIcon)
      .pointerInput(panes) { detectTapGestures(onDoubleTap = { onSettle(panes.nearest()) }) }
      .draggable(
        rememberDraggableState {
          pointer += it / density
          onChange(panes.moved(pointer.toInt()))
        },
        Orientation.Horizontal,
        interactionSource = interactions,
        reverseDirection = rtl,
        onDragStarted = { pointer = panes.x.toFloat() },
      ),
    Alignment.Center,
  ) {
    VerticalDragHandle(
      Modifier.requiredSize(48.dp)
        .onKeyEvent {
          val by =
            when (it.key) {
              Key.DirectionLeft -> if (rtl) STEP else -STEP
              Key.DirectionRight -> if (rtl) -STEP else STEP
              else -> return@onKeyEvent false
            }
          if (it.type == KeyEventType.KeyDown) onChange(panes.stepped(by))
          true
        }
        .semantics {
          val share = panes.x.toFloat() / panes.width
          contentDescription = "Library width"
          stateDescription = "${(share * 100).toInt()} percent"
          progressBarRangeInfo = ProgressBarRangeInfo(share, 0f..1f)
          setProgress {
            onChange(panes.stepped(if (it > share) STEP else -STEP))
            true
          }
        }
        .focusable(interactionSource = interactions)
        .indication(interactions, ripple(bounded = false, radius = 24.dp)),
      interactionSource = interactions,
    )
  }
}
