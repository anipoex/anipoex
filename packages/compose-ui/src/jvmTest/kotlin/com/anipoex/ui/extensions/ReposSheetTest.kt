package com.anipoex.ui.extensions

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.platform.WindowInfo
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import com.anipoex.shared.extensions.FoundRepo
import kotlin.test.Test
import kotlin.test.assertEquals

@OptIn(ExperimentalTestApi::class)
class ReposSheetTest {
  private var size by mutableStateOf(DpSize(412.dp, 800.dp))

  private fun sheet(catalog: FakeCatalog, check: ComposeUiTest.() -> Unit) = runComposeUiTest {
    setContent {
      val real = LocalWindowInfo.current
      val window =
        object : WindowInfo by real {
          override val containerDpSize = size
        }
      CompositionLocalProvider(LocalWindowInfo provides window) { ReposSheet(catalog) {} }
    }
    waitForIdle()
    check()
  }

  private fun ComposeUiTest.add(address: String) {
    onNode(hasSetTextAction()).performTextInput(address)
    onNodeWithContentDescription("Add repository").performClick()
    waitForIdle()
  }

  private fun ComposeUiTest.tap(text: String) {
    onNodeWithText(text).performClick()
    waitForIdle()
  }

  @Test
  fun addingAsksToTrustTheKey() {
    val catalog = FakeCatalog(extension(1), extension(2), repos = emptyList())
    sheet(catalog) {
      onNodeWithText("No repositories").assertIsDisplayed()
      add("https://example.org")
      onNodeWithText("Signing key 01234567…", substring = true).assertIsDisplayed()
      assertEquals(emptyList(), catalog.state.value.repos)
      tap("Trust")
      assertEquals(listOf(REPO), catalog.state.value.repos)
      onNode(hasText("Example") and hasText("2 extensions")).assertIsDisplayed()
      onNode(hasSetTextAction()).assertTextContains("")
    }
  }

  @Test
  fun aWrongAddressSaysWhyAndKeepsTheText() {
    val catalog = FakeCatalog(repos = emptyList())
    catalog.found = FoundRepo(null, "This isn't an extension repository")
    sheet(catalog) {
      add("https://example.org/nothing")
      onNodeWithText("This isn't an extension repository").assertIsDisplayed()
      onNode(hasSetTextAction()).assertTextContains("https://example.org/nothing")
      onNode(hasSetTextAction()).performTextInput("x")
      onNodeWithText("This isn't an extension repository").assertDoesNotExist()
    }
  }

  @Test
  fun aRotationKeepsWhatWasTyped() {
    sheet(FakeCatalog(repos = emptyList())) {
      onNode(hasSetTextAction()).performTextInput("https://exam")
      size = DpSize(1_000.dp, 700.dp)
      waitForIdle()
      onNode(hasSetTextAction()).assertTextContains("https://exam")
    }
  }

  @Test
  fun removingAsksAndSaysInstalledOnesStay() {
    val catalog = FakeCatalog(extension(1))
    sheet(catalog) {
      onNode(hasText("Example") and hasClickAction()).performClick()
      tap("Remove")
      onNodeWithText("Installed ones stay installed.", substring = true).assertIsDisplayed()
      tap("Remove")
      assertEquals(emptyList(), catalog.state.value.repos)
      onNodeWithText("No repositories").assertIsDisplayed()
    }
  }

  @Test
  fun aRepoThatDoesNotLoadIsSaidHere() {
    val catalog = FakeCatalog()
    sheet(catalog) {
      catalog.problems.tryEmit("Couldn't load Example")
      waitForIdle()
      onNodeWithText("Couldn't load Example").assertIsDisplayed()
    }
  }
}
