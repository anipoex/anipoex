package com.anipoex.ui.reader

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.click
import androidx.compose.ui.test.doubleClick
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.performMouseInput
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.test.runSkikoComposeUiTest
import androidx.compose.ui.test.swipe
import androidx.compose.ui.test.waitUntilAtLeastOneExists
import androidx.compose.ui.test.waitUntilDoesNotExist
import androidx.compose.ui.test.waitUntilExactlyOneExists
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasText
import androidx.compose.ui.unit.dp
import com.anipoex.shared.reader.Ending
import com.anipoex.shared.reader.Spot
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.test.StandardTestDispatcher

/** On a screen of 400 by 800, where a picture of 100 by 200 is as tall. */
@OptIn(ExperimentalTestApi::class)
class ReaderScreenTest {
  private val page = picture(200)

  // What comes back from a decoding thread must land on the test's own.
  private fun screen(width: Float, check: suspend ComposeUiTest.() -> Unit) =
    runSkikoComposeUiTest(Size(width, 800f), effectContext = StandardTestDispatcher()) { check() }

  private fun app(reader: FakeReader, check: ComposeUiTest.() -> Unit) = screen(400f) {
    if (reader.state.value == null) reader.show()
    setContent { ReaderLayer(reader) { Text("Shell") } }
    waitForIdle()
    check()
  }

  private fun pages(count: Int) = List(count) { suspend { page } }

  private fun ComposeUiTest.drawn(number: Int) =
    waitUntilExactlyOneExists(hasContentDescription("Page $number"), 5_000)

  private fun ComposeUiTest.drag(by: Float) = onRoot().performTouchInput {
    val from = if (by < 0) 700f else 300f
    down(Offset(200f, from))
    repeat(20) { moveBy(Offset(0f, by / 20)) }
    // Held still, so that nothing is flung.
    repeat(3) { advanceEventTime(100); move() }
    up()
  }

  private fun ComposeUiTest.color(x: Int, y: Int) = onRoot().captureToImage().toPixelMap()[x, y]

  @Test
  fun itSaysWhatIsReadAndCoversTheShell() = app(FakeReader(pages(3))) {
    onNodeWithText("One").assertIsDisplayed()
    onNodeWithText("Chapter 6").assertIsDisplayed()
    onNodeWithText("1 / 3").assertIsDisplayed()
    onNodeWithText("Shell").assertDoesNotExist()
  }

  @Test
  fun backToTheShell() {
    val reader = FakeReader(pages(3))
    app(reader) {
      onNodeWithContentDescription("Back").performClick()
      waitForIdle()
      onNodeWithText("Shell").assertIsDisplayed()
      onNodeWithText("Chapter 6").assertDoesNotExist()
    }
    assertEquals(listOf("close"), reader.asked)
  }

  @Test
  fun theBarHidesOnTheWayDownAndATapBringsItBack() = app(FakeReader(pages(5))) {
    drawn(1)
    drag(-60f)
    waitForIdle()
    onNodeWithText("Chapter 6").assertIsDisplayed()
    drag(-300f)
    waitForIdle()
    onNodeWithText("Chapter 6").assertDoesNotExist()
    onNodeWithText("1 / 5").assertDoesNotExist()
    onRoot().performTouchInput { click(Offset(200f, 400f)) }
    mainClock.advanceTimeBy(1_000)
    onNodeWithText("Chapter 6").assertIsDisplayed()
    drag(-300f)
    waitForIdle()
    onNodeWithText("Chapter 6").assertDoesNotExist()
    drag(600f)
    drag(600f)
    waitForIdle()
    onNodeWithText("Chapter 6").assertIsDisplayed()
  }

  @Test
  fun itOpensAtTheSavedPlaceWhateverItsPageTurnsOutToMeasure() {
    val reader = FakeReader(pages(5)).apply { spot = Spot(3, 0.5) }
    app(reader) {
      drawn(3)
      onNodeWithText("3 / 5").assertIsDisplayed()
      atItsHalf()
    }
    assertEquals(emptyList(), reader.spots, "nothing moved")
    assertFalse("ended" in reader.asked)
  }

  @Test
  fun aResizeKeepsThePlace() = screen(800f) {
    var width by mutableIntStateOf(400)
    val reader = FakeReader(pages(5)).apply { spot = Spot(3, 0.5) }
    reader.show()
    setContent { Box(Modifier.requiredSize(width.dp, 800.dp)) { ReaderLayer(reader) {} } }
    drawn(3)
    atItsHalf()
    width = 700
    waitForIdle()
    waitUntil(timeoutMillis = 5_000) { color(400, 40) == Color.Red && color(400, 90) == Color.Blue }
  }

  /** The page's blue half starts where the bar ends, which a tap takes away. */
  private fun ComposeUiTest.atItsHalf() {
    onNode(hasScrollToIndexAction()).performTouchInput { click(Offset(200f, 400f)) }
    mainClock.advanceTimeBy(1_000)
    waitUntil(timeoutMillis = 5_000) { color(200, 40) == Color.Red && color(200, 90) == Color.Blue }
  }

  @Test
  fun aFailedPageIsTriedAgainInItsPlace() {
    var broken = true
    val reader = FakeReader(listOf({ page }, { if (broken) error("Offline") else page }, { page }))
    reader.spot = Spot(2)
    reader.reloads = false
    app(reader) {
      waitUntilExactlyOneExists(hasText("Couldn't load page 2"), 5_000)
      onNodeWithText("Retry").performClick()
      waitForIdle()
      onNodeWithText("Couldn't load page 2").assertIsDisplayed()
      broken = false
      reader.reloads = true
      onNodeWithText("Retry").performClick()
      waitUntilDoesNotExist(hasText("Couldn't load page 2"), 5_000)
      drawn(2)
    }
    assertEquals(listOf("reload", "reload"), reader.asked)
  }

  @Test
  fun aFileThatIsNoPictureFailsToo() = app(FakeReader(listOf({ "file:///nothing/here.png" }))) {
    waitUntilExactlyOneExists(hasText("Couldn't load page 1"), 5_000)
  }

  @Test
  fun aChapterThatWontLoadSaysWhyAndIsAskedAgain() {
    val reader = FakeReader()
    reader.show()
    reader.state.value = reader.state.value?.copy(problem = "Login first")
    app(reader) {
      onNodeWithText("Couldn't load this chapter").assertIsDisplayed()
      onNodeWithText("Login first").assertIsDisplayed()
      onNodeWithText("Retry").performClick()
      waitUntil { reader.asked == listOf("reload") }
    }
  }

  @Test
  fun aTallPageIsDrawnToItsEnd() {
    val tall = picture(4_000)
    val reader = FakeReader(listOf({ tall })).apply { spot = Spot(1, 0.9) }
    app(reader) {
      waitUntil(timeoutMillis = 5_000) { color(200, 400) == Color.Blue }
      onNodeWithText("Chapter 6").assertIsDisplayed()
    }
  }

  @Test
  fun theEndIsReachedOnlyWithItsPagesOnScreen() {
    val waiting = FakeReader(listOf({ awaitCancellation() }))
    app(waiting) {
      onRoot().performTouchInput { click(Offset(200f, 700f)) }
      waitForIdle()
    }
    assertEquals(emptyList(), waiting.asked)
    val reader = FakeReader(pages(2))
    app(reader) {
      drawn(1)
      assertFalse("ended" in reader.asked)
      onNode(hasScrollToIndexAction()).performScrollToIndex(2)
      waitUntil(timeoutMillis = 5_000) { "ended" in reader.asked }
    }
  }

  @Test
  fun aLastPageThatFailsDoesNotKeepTheEndAway() {
    val reader = FakeReader(listOf({ page }, { error("Gone") }))
    app(reader) {
      drawn(1)
      onNode(hasScrollToIndexAction()).performScrollToIndex(2)
      waitUntil(timeoutMillis = 5_000) { "ended" in reader.asked }
    }
    val none = FakeReader(List(2) { { error("Offline") } })
    app(none) {
      waitUntilAtLeastOneExists(hasText("Couldn't load page 1"), 5_000)
      onNode(hasScrollToIndexAction()).performScrollToIndex(2)
      waitUntilAtLeastOneExists(hasText("Couldn't load page 2"), 5_000)
    }
    assertEquals(emptyList(), none.asked)
  }

  /** Its placeholder's shape, so nothing moves as it comes. */
  @Test
  fun theEndIsReachedAsTheLastPageComes() {
    val same = picture(100, width = 70)
    val last = CompletableDeferred<String>()
    val reader = FakeReader(listOf({ same }, { last.await() }))
    app(reader) {
      drawn(1)
      onNode(hasScrollToIndexAction()).performScrollToIndex(2)
      waitForIdle()
      assertFalse("ended" in reader.asked)
      last.complete(same)
      waitUntil(timeoutMillis = 5_000) { "ended" in reader.asked }
    }
  }

  @Test
  fun aListWithMorePagesShowsThem() {
    val all = mutableListOf(suspend { page }, suspend { error("Gone") })
    val reader = FakeReader(all)
    app(reader) {
      waitUntilExactlyOneExists(hasText("Couldn't load page 2"), 5_000)
      all[1] = { page }
      all += { page }
      reader.state.value = reader.state.value?.copy(pages = 3, list = 1)
      waitForIdle()
      onNodeWithContentDescription("Page 1 of 3").assertExists()
      onNode(hasScrollToIndexAction()).performScrollToIndex(1)
      drag(-200f)
      drawn(3)
      waitForIdle()
      assertFalse("ended" in reader.asked)
    }
  }

  @Test
  fun aPageComingBelowDoesNotStopTheScroll() {
    val second = CompletableDeferred<String>()
    val reader = FakeReader(listOf(suspend { page }, suspend { second.await() }) + pages(18))
    app(reader) {
      drawn(1)
      mainClock.autoAdvance = false
      onRoot().performTouchInput { swipe(Offset(200f, 700f), Offset(200f, 500f), 60) }
      mainClock.advanceTimeByFrame()
      second.complete(page)
      // Its image is read on another thread, with the scroll's clock stopped.
      while (onAllNodesWithContentDescription("Page 2").fetchSemanticsNodes().isEmpty()) {
        Thread.sleep(300)
        mainClock.advanceTimeByFrame()
      }
      assertEquals(1, reader.spots.last().page)
      mainClock.autoAdvance = true
      waitForIdle()
      assertTrue(reader.spots.last().page > 1)
    }
  }

  @Test
  fun theEndGrowingDoesNotMoveTheLastLines() {
    val tall = picture(20_000)
    val reader = FakeReader(listOf({ tall })).apply { spot = Spot(1, 0.9) }
    app(reader) {
      drawn(1)
      onNode(hasScrollToIndexAction()).performScrollToIndex(1)
      fun bottom() = onRoot().captureToImage().toPixelMap().run { (0 until 800).last { this[200, it] == Color.Blue } }
      waitUntil(timeoutMillis = 5_000) { color(200, 20) == Color.Blue }
      val before = bottom()
      reader.end(Ending(Ending.Step.Saved, listOf("Progress → 6")))
      waitForIdle()
      assertEquals(before, bottom())
    }
  }

  @Test
  fun theEndOffersTheNextChapterAndUndo() {
    val reader = FakeReader(pages(1))
    app(reader) {
      drawn(1)
      onNode(hasScrollToIndexAction()).performScrollToIndex(1)
      reader.end(Ending(Ending.Step.Confirm, listOf("Progress → 6")))
      waitForIdle()
      onNodeWithText("Not in your AniList list").assertIsDisplayed()
      onNodeWithText("Progress → 6").assertIsDisplayed()
      onNodeWithText("Not now").performClick()
      onNodeWithText("Add to list").performClick()
      reader.end(Ending(Ending.Step.Saved, listOf("Progress → 6")))
      waitForIdle()
      onNodeWithText("Saved to AniList").assertIsDisplayed()
      onNodeWithContentDescription("Undo the AniList save").performClick()
      onNodeWithText("Load chapter 7").performClick()
      onNodeWithText("Back to chapters").performClick()
      waitForIdle()
    }
    assertEquals(listOf("notNow", "add", "undo", "next", "close"), reader.asked.filter { it != "ended" })
  }

  @Test
  fun anotherChapterStartsAtItsTopWithTheBar() {
    val reader = FakeReader(pages(5))
    app(reader) {
      drawn(1)
      drag(-600f)
      waitForIdle()
      onNodeWithText("Chapter 6").assertDoesNotExist()
      reader.show(chapter = 7, visit = 2)
      waitForIdle()
      onNodeWithText("Chapter 7").assertIsDisplayed()
      onNodeWithText("1 / 5").assertIsDisplayed()
    }
  }

  @Test
  fun aDoubleTapGoesCloserAndAFingerMovesAround() = app(FakeReader(pages(3))) {
    drawn(1)
    // The first page turns from red to blue in the middle of its height.
    waitUntil(timeoutMillis = 5_000) { color(200, 300) == Color.Red }
    val edge = (0 until 800).first { color(200, it) == Color.Blue }
    onRoot().performTouchInput { doubleClick(Offset(200f, edge.toFloat())) }
    mainClock.advanceTimeBy(1_000)
    waitForIdle()
    // What was under the finger still is.
    assertEquals(Color.Red, color(200, edge - 24))
    assertEquals(Color.Blue, color(200, edge + 24))
    onRoot().performTouchInput {
      down(Offset(200f, 400f))
      repeat(10) { moveBy(Offset(0f, 20f)) }
      repeat(3) { advanceEventTime(100); move() }
      up()
    }
    waitForIdle()
    val moved = (0 until 800).last { color(200, it) == Color.Red } - edge
    assertTrue(moved in 150..200, "$moved")
  }

  /** How many times taller the first page's red half got, seen from its top. */
  private fun ComposeUiTest.closer(act: () -> Unit): Float {
    drawn(1)
    waitUntil(timeoutMillis = 5_000) { color(200, 300) == Color.Red }
    onNode(hasScrollToIndexAction()).performTouchInput { click(Offset(200f, 400f)) }
    mainClock.advanceTimeBy(1_000)
    fun edge() = (0 until 800).first { color(200, it) == Color.Blue }
    val before = edge()
    act()
    waitForIdle()
    return edge() / before.toFloat()
  }

  @Test
  fun twoFingersZoom() = app(FakeReader(pages(3))) {
    val times = closer {
      onRoot().performTouchInput {
        down(0, Offset(150f, 0f))
        down(1, Offset(250f, 0f))
        repeat(10) {
          updatePointerBy(0, Offset(-2.5f, 0f))
          updatePointerBy(1, Offset(2.5f, 0f))
          move()
        }
        up(0)
        up(1)
      }
    }
    assertEquals(1.5f, times, 0.05f)
  }

  @Test
  fun theWheelZoomsWithCtrlAndScrollsWithout() {
    val reader = FakeReader(pages(3))
    app(reader) {
      val times = closer {
        onRoot().performKeyInput { keyDown(Key.CtrlLeft) }
        onRoot().performMouseInput {
          moveTo(Offset(200f, 0f))
          scroll(-1f)
        }
        onRoot().performKeyInput { keyUp(Key.CtrlLeft) }
      }
      assertEquals(1.28f, times, 0.05f)
      onRoot().performMouseInput { scroll(3f) }
      waitForIdle()
      assertTrue(reader.spots.last().offset > 0.02, "${reader.spots.last()}")
    }
  }

  @Test
  fun theKeyboardScrolls() {
    val reader = FakeReader(pages(5))
    app(reader) {
      drawn(1)
      onRoot().performKeyInput { pressKey(Key.PageDown) }
      waitForIdle()
      val down = reader.spots.last()
      assertTrue(down.page > 1 || down.offset > 0.7, "$down")
      onRoot().performKeyInput { pressKey(Key.MoveHome) }
      waitForIdle()
      assertEquals(Spot(1), reader.spots.last())
      onRoot().performKeyInput { pressKey(Key.MoveEnd) }
      drawn(5)
      onRoot().performKeyInput { pressKey(Key.MoveEnd) }
      waitForIdle()
      onNodeWithText("Back to chapters").assertIsDisplayed()
    }
  }

  @Test
  fun aPageCanBePressedWithoutSeeingIt() = app(FakeReader(pages(3))) {
    drawn(1)
    onNodeWithContentDescription("Page 1").run {
      fetchSemanticsNode().config[SemanticsActions.OnClick].action!!()
    }
    waitForIdle()
    onNodeWithText("Chapter 6").assertDoesNotExist()
  }
}
