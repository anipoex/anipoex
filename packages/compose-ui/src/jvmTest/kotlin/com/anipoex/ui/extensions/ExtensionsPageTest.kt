package com.anipoex.ui.extensions

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.unit.dp
import com.anipoex.shared.extensions.CatalogState
import com.anipoex.shared.extensions.Language
import com.anipoex.shared.extensions.Operation
import com.anipoex.ui.Shortcut
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.update

@OptIn(ExperimentalTestApi::class)
class ExtensionsPageTest {
  private var width by mutableStateOf(412)
  private val shortcuts = MutableSharedFlow<Shortcut>(extraBufferCapacity = 1)

  private fun page(catalog: FakeCatalog, check: ComposeUiTest.() -> Unit) = runComposeUiTest {
    val model = ExtensionsModel(catalog, shortcuts)
    setContent { Box(Modifier.requiredSize(width.dp, 700.dp)) { ExtensionsPage(model) } }
    waitForIdle()
    check()
  }

  private fun ComposeUiTest.tap(text: String) {
    onNodeWithText(text).performClick()
    waitForIdle()
  }

  private fun ComposeUiTest.row(id: Int) = onNode(hasText("Source $id") and hasClickAction())

  @Test
  fun composesOnlyVisibleExtensions() {
    page(FakeCatalog(*Array(2_000) { extension(it) })) {
      val rows = onAllNodesWithText("Source ", substring = true).fetchSemanticsNodes().size
      assertTrue(rows in 5..30, "$rows rows")
    }
  }

  @Test
  fun aWideWindowUsesColumns() {
    width = 1_000
    page(FakeCatalog(extension(1), extension(2))) {
      val (first, second) = listOf(1, 2).map { row(it).fetchSemanticsNode().boundsInRoot }
      assertEquals(first.top, second.top)
      width = 412
      waitForIdle()
      assertTrue(row(1).fetchSemanticsNode().boundsInRoot.bottom <= row(2).fetchSemanticsNode().boundsInRoot.top)
    }
  }

  @Test
  fun theSearchTakesTheWholeBarWhileTyping() = page(FakeCatalog(extension(1))) {
    onNode(hasSetTextAction()).performClick()
    waitForIdle()
    onNodeWithContentDescription("Repositories").assertDoesNotExist()
  }

  @Test
  fun theButtonOfEachRowDoesWhatItSays() {
    val catalog = FakeCatalog(extension(1), extension(2, installed = true, latest = "1.6.2"))
    page(catalog) {
      onNodeWithContentDescription("Install Source 1").performClick()
      onNodeWithContentDescription("Update Source 2").performClick()
      onNodeWithContentDescription("Update all").performClick()
      assertEquals(listOf("refresh", "install p1", "update p2", "update all"), catalog.asked)
    }
  }

  @Test
  fun aRowSaysWhatItIsDoing() {
    page(FakeCatalog(extension(1).copy(operation = Operation.Installing))) {
      onNode(hasText("Source 1") and hasText("Installing…")).assertIsDisplayed()
      onNodeWithContentDescription("Install Source 1").assertDoesNotExist()
    }
  }

  @Test
  fun itsBadgesAreReadAsOneLine() = page(FakeCatalog(extension(1))) {
    onNode(hasText("Source 1") and hasText(extension(1).details)).assertIsDisplayed()
  }

  @Test
  fun uninstallingAsksFirst() {
    val catalog = FakeCatalog(extension(1, installed = true))
    page(catalog) {
      row(1).performClick()
      tap("Uninstall")
      tap("Cancel")
      assertEquals(listOf("refresh"), catalog.asked)
      row(1).performClick()
      tap("Uninstall")
      onNodeWithText("Uninstall Source 1?").assertIsDisplayed()
      tap("Uninstall")
      assertEquals("uninstall p1", catalog.asked.last())
    }
  }

  @Test
  fun itsTabPressedAgainOpensTheRepositories() = page(FakeCatalog(extension(1))) {
    shortcuts.tryEmit(Shortcut.Tab)
    waitForIdle()
    onNodeWithText("Repository URL").assertIsDisplayed()
  }

  @Test
  fun noReposPointsToAddingOne() {
    page(FakeCatalog(repos = emptyList())) {
      onNodeWithText("No repositories").assertIsDisplayed()
      tap("Add a repository")
      onNodeWithText("Repository URL").assertIsDisplayed()
    }
  }

  @Test
  fun searchingAndFilteringStartAtTheTop() {
    page(FakeCatalog(*Array(200) { extension(it, installed = it == 7) })) {
      onNode(hasScrollToIndexAction()).performScrollToIndex(150)
      onNode(hasSetTextAction()).performTextInput("source 1")
      waitForIdle()
      row(1).assertIsDisplayed()
      onNodeWithContentDescription("Clear search").performClick()
      tap("Installed")
      row(7).assertIsDisplayed()
      row(1).assertDoesNotExist()
    }
  }

  @Test
  fun aFilterWithNothingCanBeCleared() {
    page(FakeCatalog(extension(1))) {
      onNodeWithText("Updates").performScrollTo()
      tap("Updates")
      onNodeWithText("Every extension is up to date.").assertIsDisplayed()
      tap("Clear filters")
      row(1).assertIsDisplayed()
    }
  }

  @Test
  fun everyLanguageCanBeReached() {
    val codes = List(60) { Language("l$it", "Language ${10 + it}") }
    val others = codes.mapIndexed { index, it -> extension(index + 2).copy(language = it) }
    page(FakeCatalog(extension(1), *others.toTypedArray())) {
      row(5).assertDoesNotExist()
      tap("Your languages")
      onNodeWithText("Language 69").performScrollTo()
      tap("Language 69")
      row(61).assertIsDisplayed()
      row(1).assertDoesNotExist()
      tap("Language 69")
      onNodeWithText("All languages").performScrollTo()
      tap("All languages")
      row(5).assertIsDisplayed()
    }
  }

  @Test
  fun theFirstLoadShowsThatItIsWorking() {
    val catalog = FakeCatalog()
    catalog.state.update { CatalogState(repos = it.repos, loading = true) }
    page(catalog) {
      onNodeWithContentDescription("Loading extensions").assertIsDisplayed()
      onNodeWithText("Nothing here").assertDoesNotExist()
    }
  }

  @Test
  fun aPackageCanHaveAnyName() {
    val names = listOf("Available", "end", "title")
    page(FakeCatalog(*names.mapIndexed { id, it -> extension(id).copy(pkg = it) }.toTypedArray())) {
      names.indices.forEach { row(it).assertIsDisplayed() }
    }
  }
}
