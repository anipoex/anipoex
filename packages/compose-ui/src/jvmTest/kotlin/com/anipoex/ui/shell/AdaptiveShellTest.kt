package com.anipoex.ui.shell

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotDisplayed
import androidx.compose.ui.test.getBoundsInRoot
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.height
import com.anipoex.shared.layout.SavedPanes
import com.anipoex.ui.library.NoMemory
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

@OptIn(ExperimentalTestApi::class)
class AdaptiveShellTest {
  private var again = 0
  private var rows by mutableIntStateOf(100)
  private var selecting by mutableStateOf(false)
  private var signedIn by mutableStateOf(true)
  private var destination by mutableStateOf(Destination.Manga)
  private var open: (Int) -> Unit = {}

  @Test fun onlyTheOpenTabTellsItWasPressedAgain() = listOf(412, 1_000).forEach(::pressTabs)

  /** A bar on the narrow one, a rail on the wide one. */
  private fun pressTabs(width: Int) = shell(width) {
    again = 0
    val counts =
      listOf("Manga", "Extensions", "Extensions", "Manga").map {
        onNodeWithText(it).performClick()
        waitForIdle()
        again
      }
    assertEquals(listOf(1, 1, 2, 2), counts, "at $width")
  }

  @Test
  fun scrollingDownHidesTheBarAndUpBringsItBack() = shell(412) {
    val before = page()
    assertTrue(onNodeWithText("Home").getBoundsInRoot().top >= before, "the bar covers the page")
    drag(-300f)
    onNodeWithText("Home").assertIsNotDisplayed()
    assertTrue(page() > before, "the page takes the bar's place")
    drag(150f)
    onNodeWithText("Home").assertIsDisplayed()
    assertEquals(before, page())
  }

  @Test
  fun signingOutClosesTheManga() = shell(412) {
    runOnIdle { open(7) }
    onNodeWithText("Manga 7").assertIsDisplayed()
    onNodeWithText("Settings").performClick()
    signedIn = false
    waitForIdle()
    onAllNodesWithText("Manga")[0].performClick()
    onNodeWithTag("page").assertIsDisplayed()
  }

  @Test
  fun aPageThatNoLongerScrollsStillBringsItBack() = shell(412) {
    drag(-300f)
    rows = 1
    waitForIdle()
    onNodeWithText("Home").assertIsNotDisplayed()
    drag(150f)
    onNodeWithText("Home").assertIsDisplayed()
  }

  @Test
  fun anotherPageStartsWithTheBar() = shell(412) {
    drag(-300f)
    selecting = true
    waitForIdle()
    selecting = false
    waitForIdle()
    onNodeWithText("Home").assertIsDisplayed()
  }

  @Test
  fun selectingLeavesTheBottomToItsToolbar() = shell(412) {
    selecting = true
    waitForIdle()
    onNodeWithText("Home").assertIsNotDisplayed()
    drag(-300f)
    drag(150f)
    onNodeWithText("Home").assertIsNotDisplayed()
  }

  @Test
  fun aRailStaysInTheMiddleWhateverHappens() = shell(1_000) {
    val (first, last) = listOf("Home", "Settings").map { onNodeWithText(it).getBoundsInRoot() }
    val middle = (first.top + last.bottom) / 2
    assertTrue(middle in 330.dp..380.dp, "$middle")
    selecting = true
    drag(-300f)
    onNodeWithText("Home").assertIsDisplayed()
  }

  private fun ComposeUiTest.page() = onNodeWithTag("page").getBoundsInRoot().height

  private fun ComposeUiTest.drag(by: Float) {
    onNodeWithTag("page").performTouchInput {
      down(Offset(centerX, height / 2f))
      repeat(10) { moveBy(Offset(0f, by / 10)) }
      up()
    }
    waitForIdle()
  }

  private fun shell(width: Int, test: ComposeUiTest.() -> Unit) = runComposeUiTest {
    setContent {
      Box(Modifier.requiredSize(width.dp, 700.dp)) {
        AdaptiveShell(
          SavedPanes(NoMemory()),
          destination,
          { destination = it },
          { null },
          selecting,
          signedIn,
          { again++ },
          { panes, onChange ->
            open = { onChange(panes.opened(it)) }
            LazyColumn(Modifier.fillMaxSize().testTag("page")) { items(rows) { Text("Row $it", Modifier.height(40.dp)) } }
          },
          { _, manga, _ -> Text("Manga $manga") },
          {},
          {},
          {},
          fromSettings = null,
          fromHome = null,
        )
      }
    }
    test()
  }
}
