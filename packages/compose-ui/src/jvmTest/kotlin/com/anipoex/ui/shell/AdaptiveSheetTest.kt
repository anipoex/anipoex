package com.anipoex.ui.shell

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.Text
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.platform.WindowInfo
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import kotlin.test.Test
import kotlin.test.assertTrue

@OptIn(ExperimentalTestApi::class)
class AdaptiveSheetTest {
  @Test fun aBottomSheetGrowsSmoothly() = growsSmoothly(width = 412)

  @Test fun aDialogGrowsSmoothly() = growsSmoothly(width = 1_000)

  /** Both rise as they grow, so their first line shows each step. */
  private fun growsSmoothly(width: Int) = runComposeUiTest {
    var tall by mutableStateOf(false)
    setContent {
      val real = LocalWindowInfo.current
      val window =
        object : WindowInfo by real {
          override val containerDpSize = DpSize(width.dp, 700.dp)
        }
      CompositionLocalProvider(LocalWindowInfo provides window) {
        AdaptiveSheet({}) {
          Column {
            Text("Title")
            Box(Modifier.fillMaxWidth().height(if (tall) 400.dp else 100.dp))
          }
        }
      }
    }
    fun top() = onNodeWithText("Title").fetchSemanticsNode().boundsInWindow.top
    waitForIdle()
    val from = top()
    mainClock.autoAdvance = false
    tall = true
    val steps =
      (1..90).map {
        mainClock.advanceTimeByFrame()
        waitForIdle()
        top()
      }
    val to = steps.last()
    assertTrue(from - to > 100, "it never grew: from $from to $to")
    val between = steps.distinct().count { it < from - 1 && it > to + 1 }
    assertTrue(between >= 5, "it jumped: $from, ${steps.distinct()}")
  }
}
