package com.anipoex.ui.reader

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import com.anipoex.shared.reader.MAX_SCALE

/** How much closer the strip is and how far sideways; the way down is its own scroll. */
internal class Zoom {
  var scale by mutableFloatStateOf(1f)
    private set

  var x by mutableFloatStateOf(0f)
    private set

  /** The screen's, in pixels. */
  var width = 0

  /** Keeps in place what is under [focus]; returns how far the strip has to scroll for it. */
  fun by(factor: Float, focus: Offset): Float {
    val before = scale
    val under = (focus.x - x) / before
    scale = (before * factor).coerceIn(1f, MAX_SCALE.toFloat())
    x = inside(focus.x - under * scale)
    return focus.y / before - focus.y / scale
  }

  /** Returns how much of [by] there was room for. */
  fun pan(by: Float): Float {
    val before = x
    x = inside(x + by)
    return x - before
  }

  private fun inside(x: Float) = x.coerceIn((1 - scale) * width, 0f)
}
