package com.anipoex.ui.library

import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.performMouseInput
import androidx.compose.ui.test.runComposeUiTest
import kotlin.test.Test
import kotlin.test.assertEquals

@OptIn(ExperimentalTestApi::class)
class GenreChipsTest {
  /** A shadow shows through a chip with no fill, as a dark ring inside its border. */
  @Test fun aHoveredChipIsOneColor() = runComposeUiTest {
    setContent { GenreChips(listOf("Action"), "Action", rememberLazyListState()) {} }
    val chip = onNode(hasText("All genres") and hasClickAction())
    chip.performMouseInput { moveTo(center) }
    mainClock.advanceTimeBy(1_000)
    val pixels = chip.captureToImage().toPixelMap()
    // From past the border to before the label.
    val colors = (3..13).map { pixels[it, pixels.height / 2] }.distinct()
    assertEquals(1, colors.size, "$colors")
  }
}
