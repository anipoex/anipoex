package com.anipoex.ui.shell

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.performMouseInput
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.test.requestFocus
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.unit.dp
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.layout.Shown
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

  @Test fun arrowsMoveTheFocusedDivider() = shell {
    divider.requestFocus()
    divider.performKeyInput { pressKey(Key.DirectionLeft) }
    assertEquals(593, panes.x)
    divider.performKeyInput { pressKey(Key.DirectionRight) }
    assertEquals(633, panes.x)
  }

  @Test fun aMangaThatIsGoneStillLeadsBack() = runComposeUiTest {
    var shown by mutableStateOf(Panes(963, manga = 1, shown = Shown.Detail))
    setContent { DetailPane(shown, null) { shown = it } }
    onNodeWithContentDescription("Back").performClick()
    assertEquals(Shown.Both, shown.shown)
  }

  @Test fun aScreenReaderMovesTheDivider() = shell {
    divider.performSemanticsAction(SemanticsActions.SetProgress) { it(0.1f) }
    assertEquals(593, panes.x)
  }
}
