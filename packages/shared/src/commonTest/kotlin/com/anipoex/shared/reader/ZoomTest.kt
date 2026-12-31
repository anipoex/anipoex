package com.anipoex.shared.reader

import kotlin.test.Test
import kotlin.test.assertEquals

class ZoomTest {
  @Test
  fun aDoubleTapGoesUpToThreeAndBack() {
    assertEquals(listOf(2.0, 3.0, 1.0), listOf(1.0, 2.0, 3.0).map(::nextScale))
    // A pinch that stopped just short of a step counts as on it.
    assertEquals(listOf(2.0, 3.0, 1.0), listOf(1.5, 1.95, 2.95).map(::nextScale))
  }
}
