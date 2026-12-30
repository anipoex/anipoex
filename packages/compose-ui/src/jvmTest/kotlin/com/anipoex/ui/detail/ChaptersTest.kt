package com.anipoex.ui.detail

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.UriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.MouseButton
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.click
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performMouseInput
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.runSkikoComposeUiTest
import androidx.compose.ui.test.swipeDown
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.sources.Notice
import com.anipoex.shared.sources.Remedy
import com.anipoex.ui.Problems
import com.anipoex.ui.community.FakeOpenThread
import com.anipoex.ui.community.FakeReviews
import com.anipoex.ui.community.FakeThreads
import kotlin.test.Test
import kotlin.test.assertEquals

@OptIn(ExperimentalTestApi::class)
class ChaptersTest {
  private val sources = FakeSources()
  private val details = OnePage()
  private val links = mutableListOf<String>()

  private fun app(width: Int = 412, check: ComposeUiTest.() -> Unit) = runSkikoComposeUiTest(Size(width.toFloat(), 1600f)) {
    val library = OneManga(null)
    val thread = FakeOpenThread()
    val model = DetailModel(library, details, FakeReviews(), FakeThreads(), thread, sources)
    val handler =
      object : UriHandler {
        override fun openUri(uri: String) {
          links += uri
        }
      }
    setContent {
      CompositionLocalProvider(LocalUriHandler provides handler) {
        Box(Modifier.fillMaxSize()) {
          DetailPane(model, Panes(width, compact = true, manga = 1), 1) {}
          Problems(library, thread, sources = sources)
        }
      }
    }
    waitForIdle()
    check()
  }

  private fun ComposeUiTest.tap(text: String) {
    onNodeWithText(text).performClick()
    waitForIdle()
  }

  private fun ComposeUiTest.menu() {
    onNode(hasContentDescription("Switch source", substring = true)).performClick()
    waitForIdle()
  }

  @Test
  fun choosingASourceShowsItsChapters() = app {
    onNodeWithText("Pick a source").assertIsDisplayed()
    tap("Choose a source")
    onNodeWithContentDescription("Source A, EN, 3 new, chapter 3, 2 hours ago").performClick()
    waitForIdle()
    assertEquals(listOf("choose A"), sources.asked)
    onNodeWithText("Sources (2)").assertDoesNotExist()
    onNodeWithText("Chapter 3").assertIsDisplayed()
    onNodeWithText("Sep 3, 2025", useUnmergedTree = true).assertIsDisplayed()
    onNodeWithText("40 chapters").assertIsDisplayed()
    assertEquals(1, onAllNodesWithContentDescription("Read").fetchSemanticsNodes().size)
  }

  @Test
  fun aPullAsksForThePageAndTheChaptersFromAnyTab() = app {
    tap("Reviews")
    onNode(hasScrollToIndexAction()).performTouchInput { swipeDown() }
    waitForIdle()
    assertEquals(1 to listOf("refresh"), details.retries to sources.asked)
  }

  @Test
  fun theSearchLeavesOnlyWhatItNames() = app {
    tap("Source")
    onNodeWithText("Not started").assertIsDisplayed()
    val field = onNode(hasText("Search sources"))
    field.performTextInput("b")
    waitForIdle()
    onNodeWithContentDescription("Source A", substring = true).assertDoesNotExist()
    onNodeWithContentDescription("Source B", substring = true).assertIsDisplayed()
    onNodeWithContentDescription("Clear search").performClick()
    waitForIdle()
    onNodeWithContentDescription("Source A", substring = true).assertIsDisplayed()
  }

  @Test
  fun aLongPressOpensARowsMenu() {
    sources.choose("A")
    app {
      tap("Source A")
      onNodeWithText("Reading on Source A · c.1").assertIsDisplayed()
      val chosen = onNode(hasContentDescription("Source A, EN", substring = true)).assertIsSelected()
      assertEquals(Role.RadioButton, chosen.fetchSemanticsNode().config[SemanticsProperties.Role])
      onNode(hasContentDescription("Source B, EN", substring = true)).performTouchInput { longClick() }
      waitForIdle()
      onNodeWithText("Open website").assertDoesNotExist()
      onNodeWithText("See error").performTouchInput { click() }
      waitForIdle()
      onNodeWithText("Couldn't read Source B").assertIsDisplayed()
      onNodeWithText("HTTP 403").assertIsDisplayed()
      onNodeWithText("Close").performTouchInput { click() }
      waitForIdle()
      onNodeWithText("Sources (2)").assertIsDisplayed()
      assertEquals(listOf("choose A"), sources.asked)
    }
  }

  @Test
  fun aRightClickOpensARowsMenu() {
    sources.choose("A")
    app {
      tap("Source A")
      onNode(hasContentDescription("Source A, EN", substring = true)).performMouseInput { click(button = MouseButton.Secondary) }
      waitForIdle()
      tap("Deselect")
      assertEquals(listOf("choose A", "deselect"), sources.asked)
    }
  }

  @Test
  fun theMenuChangesSourceAndTheChangeCanBeUndone() {
    sources.choose("B")
    app {
      onNodeWithContentDescription("Switch source, another source has 2 more chapters").assertIsDisplayed()
      menu()
      onNodeWithContentDescription("chapter 3, 2 new").assertExists()
      tap("Source A")
      onNodeWithText("Switched to Source A").assertIsDisplayed()
      tap("Undo")
      assertEquals(listOf("choose B", "choose A", "undo"), sources.asked)
    }
  }

  @Test
  fun theMenuRefreshesAndOpensThePage() {
    sources.choose("A")
    app {
      menu()
      onNodeWithText("No other source matched").assertIsNotEnabled()
      tap("Open website")
      menu()
      tap("Refresh")
      menu()
      tap("More sources…")
      onNodeWithText("Sources (2)").assertIsDisplayed()
      assertEquals(listOf("https://example.org/A"), links)
      assertEquals(listOf("choose A", "refresh"), sources.asked)
    }
  }

  @Test
  fun changingTheTabLeavesTheSynopsisOpen() {
    sources.choose("A")
    app {
      tap("More")
      tap("Reviews")
      onNodeWithText("Less").assertExists()
    }
  }

  @Test
  fun aFailureIsTriedAgainFromItsButton() {
    sources.state.value =
      sources.state.value.copy(notice = Notice("Couldn't load chapters", "Login first", Remedy.Retry))
    app(width = 900) {
      onNodeWithText("Login first").assertIsDisplayed()
      tap("Try again")
      assertEquals(listOf("refresh"), sources.asked)
    }
  }
}
