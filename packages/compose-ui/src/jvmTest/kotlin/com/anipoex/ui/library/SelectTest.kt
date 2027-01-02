package com.anipoex.ui.library

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.click
import androidx.compose.ui.test.getBoundsInRoot
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.performMouseInput
import androidx.compose.ui.test.performMultiModalInput
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.test.requestFocus
import androidx.compose.ui.test.rightClick
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.test.swipeLeft
import androidx.compose.ui.test.withKeyDown
import androidx.compose.ui.unit.dp
import androidx.navigationevent.DirectNavigationEventInput
import androidx.navigationevent.NavigationEventDispatcher
import androidx.navigationevent.NavigationEventDispatcherOwner
import androidx.navigationevent.compose.LocalNavigationEventDispatcherOwner
import com.anipoex.shared.layout.LIBRARY_MIN
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.library.SavedListOptions
import com.anipoex.shared.session.SessionState
import com.anipoex.shared.session.Viewer
import com.anipoex.shared.sources.Said
import com.anipoex.ui.Problems
import com.anipoex.ui.Shortcut
import com.anipoex.ui.community.FakeOpenThread
import com.anipoex.ui.downloads.FakeDownloads
import com.anipoex.ui.trackers.FakeTracker
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.runBlocking

@OptIn(ExperimentalTestApi::class)
class SelectTest {
  private var panes by mutableStateOf(Panes(412, compact = true))

  private val scan = FakeScan()
  private val downloads = FakeDownloads()
  private val tracker = FakeTracker()
  private val shortcuts = MutableSharedFlow<Shortcut>(extraBufferCapacity = 1)
  private val system = DirectNavigationEventInput()
  private val owner =
    object : NavigationEventDispatcherOwner {
      override val navigationEventDispatcher = NavigationEventDispatcher().apply { addInput(system) }
    }

  private val notes = MutableSharedFlow<Pair<Said, () -> Unit>>(extraBufferCapacity = 1)

  private fun app(count: Int = 12, check: ComposeUiTest.(FakeLibrary) -> Unit) = runComposeUiTest {
    val library = FakeLibrary(count)
    val model = LibraryModel(library, SavedListOptions(NoMemory()), scan, downloads, tracker, shortcuts) {}
    setContent {
      Box(Modifier.requiredSize(panes.width.dp, 800.dp)) {
        CompositionLocalProvider(LocalNavigationEventDispatcherOwner provides owner) {
          LibraryPane(model, SessionState.SignedIn(Viewer(7, "Reader", null)), panes) { panes = it }
          Problems(library, FakeOpenThread(), selecting = model.selection.active, scan = scan, notes = notes)
        }
      }
    }
    settle()
    check(library)
  }

  private fun ComposeUiTest.settle() {
    waitForIdle()
    Thread.sleep(100)
    waitForIdle()
  }

  private fun ComposeUiTest.card(id: Int) = onNodeWithContentDescription("Manga $id, 12 of 40 chapters read")

  private fun ComposeUiTest.tap(text: String) {
    onNodeWithText(text).performClick()
    waitForIdle()
  }

  private fun ComposeUiTest.press(label: String) {
    onNodeWithContentDescription(label).performClick()
    waitForIdle()
  }

  private fun ComposeUiTest.select(id: Int) {
    card(id).performTouchInput { longClick() }
    waitForIdle()
    tap("Select")
  }

  @Test
  fun aLongPressOpensTheMenuAndSelectPicksTheCard() = app {
    card(2).performTouchInput { longClick() }
    waitForIdle()
    onNodeWithText("Open on AniList").assertIsDisplayed()
    assertNull(panes.manga, "a long press opens nothing")
    tap("Select")
    onNodeWithText("1 selected").assertIsDisplayed()
    card(2).assertIsSelected()
    card(1).assertIsNotSelected()
  }

  @Test
  fun aRightClickOpensTheMenuToo() = app {
    card(2).performMouseInput { rightClick() }
    waitForIdle()
    onNodeWithText("Select").assertIsDisplayed()
    assertNull(panes.manga)
  }

  @Test
  fun aCardDownloadsFromItsMenu() = app {
    card(2).performTouchInput { longClick() }
    waitForIdle()
    onNodeWithText("Delete downloads").assertDoesNotExist()
    tap("Unread")
    assertEquals(listOf("download 2 Unread"), downloads.asked)
  }

  @Test
  fun thePickedOnesDownloadAndDelete() = app {
    select(2)
    card(3).performClick()
    press("Downloads")
    tap("Next chapter")
    press("Downloads")
    tap("Delete downloads")
    assertEquals(listOf("download 2, 3 Next", "delete 2, 3"), downloads.asked)
  }

  @Test
  fun whileSelectingATapPicksAndOpensNothing() = app {
    select(2)
    card(3).performClick()
    card(2).performClick()
    waitForIdle()
    onNodeWithText("1 selected").assertIsDisplayed()
    card(3).assertIsSelected()
    assertNull(panes.manga)
    press("Close selection")
    card(3).performClick()
    assertEquals(3, panes.manga)
  }

  @Test
  fun nothingPickedStaysAndCanDoNothing() = app {
    select(2)
    card(2).performClick()
    waitForIdle()
    onNodeWithText("Select manga").assertIsDisplayed()
    onNodeWithContentDescription("Status").assertIsNotEnabled()
    onNodeWithContentDescription("Remove from list").assertIsNotEnabled()
  }

  /** On a desktop, Escape is the way back. */
  @Test
  fun backEndsTheSelection() = app {
    select(2)
    system.backCompleted()
    waitForIdle()
    onNodeWithText("1 selected").assertDoesNotExist()
    onNode(hasSetTextAction()).assertIsDisplayed()
  }

  @Test
  fun ctrlClickAndShiftClickPick() = app {
    panes = Panes(963)
    settle()
    card(2).performMultiModalInput { key { withKeyDown(Key.CtrlLeft) { this@performMultiModalInput.mouse { click() } } } }
    waitForIdle()
    onNodeWithText("1 selected").assertIsDisplayed()
    card(5).performMultiModalInput { key { withKeyDown(Key.ShiftLeft) { this@performMultiModalInput.mouse { click() } } } }
    waitForIdle()
    onNodeWithText("4 selected").assertIsDisplayed()
    assertNull(panes.manga)
  }

  @Test
  fun ctrlAPicksWhatIsShown() = app {
    panes = Panes(963)
    settle()
    onNode(hasSetTextAction()).performTextInput("Manga 1")
    mainClock.advanceTimeBy(200)
    settle()
    card(1).requestFocus()
    onRoot().performKeyInput { withKeyDown(Key.CtrlLeft) { pressKey(Key.A) } }
    waitForIdle()
    onNodeWithText("4 selected").assertIsDisplayed()
  }

  @Test
  fun theBarPicksAllNoneAndTheOthers() = app {
    select(2)
    press("Select all")
    onNodeWithText("12 selected").assertIsDisplayed()
    press("Deselect all")
    onNodeWithText("Select manga").assertIsDisplayed()
    card(1).performClick()
    waitForIdle()
    press("Invert selection")
    onNodeWithText("11 selected").assertIsDisplayed()
  }

  @Test
  fun theNarrowestLibraryStillFitsTheBar() = app {
    panes = Panes(963, manga = 1).moved(LIBRARY_MIN)
    settle()
    select(2)
    for (label in listOf("Close selection", "Select all", "Deselect all", "Invert selection"))
      onNodeWithContentDescription(label).assertIsDisplayed()
    onNodeWithText("1 selected").assertIsDisplayed()
  }

  @Test
  fun theOpenMangaIsNotMarkedWhileSelecting() = app {
    panes = Panes(963, manga = 1)
    settle()
    card(1).assertIsSelected()
    select(2)
    card(1).assertIsNotSelected()
    press("Close selection")
    card(1).assertIsSelected()
  }

  @Test
  fun aStatusMovesThemAndEndsWhenNoneIsLeft() = app { library ->
    select(2)
    card(3).performClick()
    waitForIdle()
    press("Status")
    tap("Paused")
    settle()
    assertEquals(listOf("Paused [2, 3]"), library.asked)
    onNode(hasSetTextAction()).assertIsDisplayed()
  }

  @Test
  fun aMixedListTakesAllAndAFullOneLetsGo() = app { library ->
    select(2)
    press("Custom lists")
    tap("Best")
    press("Custom lists")
    tap("Later")
    assertEquals(listOf("Best true [2]", "Later false [2]"), library.asked)
    onNodeWithText("1 selected").assertIsDisplayed()
  }

  @Test
  fun removingAsksFirst() = app { library ->
    select(2)
    press("Remove from list")
    onNodeWithText("Remove 1 manga from your list?").assertIsDisplayed()
    tap("Cancel")
    assertTrue(library.asked.isEmpty())
    press("Remove from list")
    tap("Remove")
    assertEquals(listOf("remove [2]"), library.asked)
  }

  @Test
  fun aSwipeStaysInTheList() = app {
    select(2)
    onRoot().performTouchInput { swipeLeft() }
    settle()
    onNodeWithText("1 selected").assertIsDisplayed()
    card(2).assertIsSelected()
  }

  @Test
  fun aResizeKeepsTheSelection() = app {
    select(2)
    panes = Panes(963)
    settle()
    onNodeWithText("1 selected").assertIsDisplayed()
    panes = Panes(963, manga = 1).moved(300)
    settle()
    onNodeWithText("1 selected").assertIsDisplayed()
    card(3).performClick()
    waitForIdle()
    onNodeWithText("2 selected").assertIsDisplayed()
    assertEquals(1, panes.manga)
  }

  @Test
  fun theBarDoesNotMoveTheCards() = app {
    val before = card(2).fetchSemanticsNode().boundsInRoot
    select(2)
    settle()
    assertEquals(before, card(2).fetchSemanticsNode().boundsInRoot)
  }

  @Test
  fun aNoticeStaysAboveTheToolbar() = app { library ->
    select(2)
    val toolbar = onNodeWithContentDescription("Status").getBoundsInRoot().top
    runBlocking { library.problems.emit("1 change couldn't be saved.") }
    settle()
    assertTrue(onNodeWithText("1 change couldn't be saved.").getBoundsInRoot().bottom < toolbar)
    library.state.value = library.state.value.copy(failed = true)
    shortcuts.tryEmit(Shortcut.Refresh)
    mainClock.advanceTimeBy(700)
    settle()
    assertTrue(onNodeWithText("Couldn't refresh your library").getBoundsInRoot().bottom < toolbar)
  }

  @Test
  fun aSelectionIsScanned() = app {
    select(2)
    card(3).performClick()
    press("Scan")
    tap("Scan for new chapters")
    press("Scan")
    tap("Rescan everything")
    assertEquals(listOf("start [2, 3]", "start [2, 3] again"), scan.asked)
  }

  @Test
  fun aCardScansOnlyItsManga() = app {
    card(2).performTouchInput { longClick() }
    waitForIdle()
    onNodeWithText("Manga 2").assertIsDisplayed()
    tap("Scan for new chapters")
    assertEquals(listOf("scan 2"), scan.asked)
  }

  @Test
  fun theSummaryOffersToUndoItsPicks() = app {
    scan.said.tryEmit(Said("No new chapters · 2 sources picked", "Undo picks"))
    waitForIdle()
    onNodeWithText("No new chapters · 2 sources picked").assertIsDisplayed()
    tap("Undo picks")
    assertEquals(listOf("undo"), scan.asked)
  }

  @Test
  fun theConnectionDoesNotTakeTheUndoAway() = app {
    scan.said.tryEmit(Said("2 sources picked", "Undo picks"))
    waitForIdle()
    notes.tryEmit(Said("Back online", "View") to {})
    waitForIdle()
    onNodeWithText("Back online").assertDoesNotExist()
    tap("Undo picks")
    assertEquals(listOf("undo"), scan.asked)
    onNodeWithText("Back online").assertIsDisplayed()
  }
}
