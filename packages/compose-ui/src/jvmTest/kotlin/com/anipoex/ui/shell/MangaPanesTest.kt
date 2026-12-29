package com.anipoex.ui.shell

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.doubleClick
import androidx.compose.ui.test.getBoundsInRoot
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.performMouseInput
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.test.requestFocus
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.unit.DpRect
import androidx.compose.ui.unit.dp
import com.anipoex.shared.layout.Panes
import kotlin.test.Test
import kotlin.test.assertEquals

@OptIn(ExperimentalTestApi::class)
class MangaPanesTest {
  private var panes by mutableStateOf(Panes(963, manga = 1))

  private fun shell(check: ComposeUiTest.() -> Unit) = runComposeUiTest {
    setContent {
      Box(Modifier.requiredSize(963.dp, 700.dp)) { MangaPanes(panes, { panes = it }, {}, { _, _ -> }) }
    }
    check()
  }

  private val ComposeUiTest.divider get() = onNodeWithContentDescription("Library width")

  @Test fun draggingFollowsThePointerAndSticks() = shell {
    divider.performMouseInput {
      moveTo(center)
      press()
      repeat(10) { moveBy(Offset(-10f, 0f)) }
    }
    waitForIdle()
    val moved = panes.x
    assertEquals(true, moved in 530..545, "x is $moved")
    divider.performMouseInput {
      repeat(5) { moveBy(Offset(-100f, 0f)) }
      release()
    }
    waitForIdle()
    assertEquals(0, panes.x)
  }

  @Test fun thePageKeepsWhatWasWrittenWhenTheWindowNarrows() = runComposeUiTest {
    var width by mutableStateOf(963)
    var made = 0
    setContent {
      val compact = width < 600
      Box(Modifier.requiredSize(width.dp, 700.dp)) {
        MangaPanes(panes.resized(width, compact), { panes = it }, {}, { _, _ -> remember { made++ } })
      }
    }
    waitForIdle()
    width = 500
    waitForIdle()
    width = 963
    waitForIdle()
    assertEquals(1, made)
  }

  @Test fun aDoubleClickGoesToTheNearestDivision() {
    panes = panes.moved(560)
    shell {
      divider.performMouseInput { doubleClick() }
      waitForIdle()
      assertEquals(633, panes.x)
    }
  }

  @Test fun arrowsMoveTheFocusedDivider() = shell {
    divider.requestFocus()
    divider.performKeyInput { pressKey(Key.DirectionLeft) }
    assertEquals(593, panes.x)
    divider.performKeyInput { pressKey(Key.DirectionRight) }
    assertEquals(633, panes.x)
  }

  @Test fun aScreenReaderMovesTheDivider() = shell {
    divider.performSemanticsAction(SemanticsActions.SetProgress) { it(0.1f) }
    assertEquals(593, panes.x)
  }

  @Test fun theLibraryIsACardOnAWideWindow() = runComposeUiTest {
    var width by mutableStateOf(963)
    setContent {
      Box(Modifier.requiredSize(width.dp, 700.dp)) {
        MangaPanes(panes.resized(width, width < 600), { panes = it }, { Box(Modifier.fillMaxSize().testTag("library")) }, { _, _ -> })
      }
    }
    val library = onNodeWithTag("library").getBoundsInRoot()
    assertEquals(8.dp, library.top)
    assertEquals(684.dp, library.bottom)
    assertEquals(621.dp, library.right)
    panes = Panes(500)
    width = 500
    waitForIdle()
    assertEquals(DpRect(0.dp, 0.dp, 500.dp, 700.dp), onNodeWithTag("library").getBoundsInRoot())
  }
}
