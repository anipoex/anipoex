package com.anipoex.ui.library

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.unit.dp
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.library.SavedListOptions
import com.anipoex.shared.session.SessionState
import com.anipoex.shared.session.Viewer
import com.anipoex.ui.downloads.FakeDownloads
import com.anipoex.ui.trackers.FakeTracker
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.coroutines.CompletableJob
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.emptyFlow

@OptIn(ExperimentalTestApi::class)
class ManageListsTest {
  private var panes by mutableStateOf(Panes(412, compact = true))
  private lateinit var model: LibraryModel

  private fun app(vararg names: String, check: ComposeUiTest.(FakeLibrary) -> Unit) = runComposeUiTest {
    val library = FakeLibrary(12, names.toList())
    val options = SavedListOptions(NoMemory())
    model = LibraryModel(library, options, FakeScan(), FakeDownloads(), FakeTracker(), emptyFlow()) {}
    setContent {
      Box(Modifier.requiredSize(panes.width.dp, 800.dp)) {
        LibraryPane(model, SessionState.SignedIn(Viewer(7, "Reader", null)), panes) { panes = it }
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

  private fun ComposeUiTest.manage() {
    press("More")
    tap("Manage lists…")
  }

  private fun ComposeUiTest.press(label: String) {
    onNodeWithContentDescription(label).performClick()
    waitForIdle()
  }

  private fun ComposeUiTest.tap(text: String) {
    onNodeWithText(text).performClick()
    waitForIdle()
  }

  /** The tab behind has the name too, but not the count beside it. */
  private fun ComposeUiTest.row(name: String) = onNode(hasText(name) and hasText("12 manga") and hasClickAction())

  private fun ComposeUiTest.menu(name: String, item: String) {
    row(name).performClick()
    waitForIdle()
    tap(item)
  }

  private val FakeLibrary.lists
    get() = state.value.names

  @Test
  fun aNewListJoinsTheOthers() = app("Best") { library ->
    manage()
    onNodeWithText("New list").performTextInput(" Later ")
    press("Create list")
    settle()
    row("Later").assertIsDisplayed()
    assertEquals(listOf("Best", "Later"), library.lists)
  }

  @Test
  fun aNameAlreadyTakenSaysSo() = app("Best", "Later") { library ->
    manage()
    menu("Later", "Rename")
    val field = onNodeWithText("Rename “Later”")
    // Typed over the old name, which starts selected.
    field.performTextInput("best")
    press("Save name")
    onNodeWithText("You already have this list").assertIsDisplayed()
    field.performTextReplacement("Someday")
    press("Save name")
    settle()
    assertEquals(listOf("Best", "Someday"), library.lists)
    onNodeWithText("New list").assertIsDisplayed()
  }

  @Test
  fun aRenameCanBeLeft() = app("Best") { library ->
    manage()
    menu("Best", "Rename")
    press("Cancel rename")
    onNodeWithText("New list").assertIsDisplayed()
    assertEquals(listOf("Best"), library.lists)
  }

  @Test
  fun deletingAsksAndSaysItsMangaStay() = app("Best", "Later") { library ->
    manage()
    menu("Best", "Delete")
    onNodeWithText("Its 12 manga stay on your list under their status.", substring = true).assertIsDisplayed()
    tap("Cancel")
    assertEquals(listOf("Best", "Later"), library.lists)
    menu("Best", "Delete")
    tap("Delete")
    settle()
    assertEquals(listOf("Later"), library.lists)
  }

  @Test
  fun whileOneGoesTheOthersWait() = app("Best", "Later") { library ->
    val answer: CompletableJob = Job()
    library.listAnswer = answer
    manage()
    menu("Best", "Delete")
    tap("Delete")
    row("Later").assertIsNotEnabled()
    answer.complete()
    settle()
    menu("Later", "Rename")
    onNodeWithText("Rename “Later”").assertIsDisplayed()
  }

  @Test
  fun aDeletionThatFailsSaysSo() = app("Best") { library ->
    library.listProblem = "Couldn't delete the list"
    manage()
    menu("Best", "Delete")
    tap("Delete")
    settle()
    onNodeWithText("Couldn't delete the list").assertIsDisplayed()
    row("Best").assertIsDisplayed()
  }

  @Test
  fun anOpenListThatIsDeletedShowsReading() = app("Best", "Later") {
    onNodeWithContentDescription("Best, 12").performScrollTo().performClick()
    settle()
    manage()
    menu("Best", "Delete")
    tap("Delete")
    settle()
    onNodeWithContentDescription("Manga 1, 12 of 40 chapters read").assertIsDisplayed()
  }

  @Test
  fun closingTheSheetDoesNotStopADeletion() = app("Best", "Later") { library ->
    val answer: CompletableJob = Job()
    library.listAnswer = answer
    onNodeWithContentDescription("Best, 12").performScrollTo().performClick()
    settle()
    manage()
    menu("Best", "Delete")
    tap("Delete")
    press("Close")
    settle()
    answer.complete()
    settle()
    onNodeWithContentDescription("Manga 1, 12 of 40 chapters read").assertIsDisplayed()
  }

  @Test
  fun aDeletionThatFailsWithTheSheetClosedSaysSo() = app("Best") { library ->
    val answer: CompletableJob = Job()
    library.listAnswer = answer
    library.listProblem = "Couldn't delete the list"
    manage()
    menu("Best", "Delete")
    tap("Delete")
    press("Close")
    settle()
    answer.complete()
    settle()
    onNodeWithText("Couldn't delete the list").assertIsDisplayed()
  }

  @Test
  fun deletingAnEarlierListKeepsTheSelection() = app("Best", "Later", "Last") { library ->
    library.held["custom:Later"] = setOf(1)
    onNodeWithContentDescription("Later, 12").performScrollTo().performClick()
    settle()
    model.selection = model.selection.started(1)
    waitForIdle()
    press("Custom lists")
    tap("Manage lists…")
    menu("Best", "Delete")
    tap("Delete")
    settle()
    assertEquals(setOf(1), model.selection.picked)
  }

  @Test
  fun noListsSaysHowToMakeOne() = app {
    manage()
    onNodeWithText("No custom lists yet").assertIsDisplayed()
  }

  @Test
  fun aNarrowLibraryManagesThemFromItsMenu() = app("Best") {
    panes = Panes(963, manga = 1).moved(400)
    settle()
    press("List: Reading, 12")
    tap("Manage lists…")
    row("Best").assertIsDisplayed()
  }

  @Test
  fun aSelectionManagesThemToo() = app("Best") {
    onNodeWithContentDescription("Manga 1, 12 of 40 chapters read").performTouchInput { longClick() }
    waitForIdle()
    tap("Select")
    press("Custom lists")
    tap("Manage lists…")
    row("Best").assertIsDisplayed()
    onNode(hasSetTextAction() and hasText("New list")).assertIsDisplayed()
  }
}
