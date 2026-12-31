package com.anipoex.ui.reader

import androidx.compose.ui.geometry.Offset
import kotlin.test.Test
import kotlin.test.assertEquals

class ZoomTest {
  private val zoom = Zoom().apply { width = 400 }

  /** Where the strip's point under [at] is, sideways and down from the top of the screen's. */
  private fun point(at: Offset) = Offset((at.x - zoom.x) / zoom.scale, at.y / zoom.scale)

  @Test
  fun aPinchKeepsItsPointUnderTheFingers() {
    val focus = Offset(300f, 500f)
    val before = point(focus)
    val scrolled = zoom.by(2f, focus)
    assertEquals(2f, zoom.scale)
    assertEquals(before.x, point(focus).x)
    assertEquals(before.y, point(focus).y + scrolled)
  }

  @Test
  fun itStaysBetweenOneAndThree() {
    zoom.by(9f, Offset(0f, 0f))
    assertEquals(3f, zoom.scale)
    zoom.by(0.1f, Offset(400f, 0f))
    assertEquals(1f to 0f, zoom.scale to zoom.x)
  }

  @Test
  fun theStripNeverLeavesTheScreensSides() {
    zoom.by(2f, Offset(200f, 0f))
    assertEquals(200f, zoom.pan(900f))
    assertEquals(0f, zoom.x)
    assertEquals(-400f, zoom.pan(-900f))
    assertEquals(0f, zoom.pan(-1f))
  }
}
