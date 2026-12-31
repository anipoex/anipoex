package com.anipoex.ui.stats

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.UriHandler
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.hasScrollToKeyAction
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToKey
import androidx.compose.ui.test.runComposeUiTest
import com.anipoex.shared.stats.StatsState
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.coroutines.test.StandardTestDispatcher

@OptIn(ExperimentalTestApi::class)
class StatsPageTest {
  private val asked = mutableListOf<Any>()

  // Unconfined, a scroll draws the new rows inside itself, and an icon among them waits for it forever.
  private fun page(stats: FakeStats, check: ComposeUiTest.() -> Unit) = runComposeUiTest(StandardTestDispatcher()) {
    val links = object : UriHandler {
      override fun openUri(uri: String) {
        asked += uri
      }
    }
    setContent {
      CompositionLocalProvider(LocalUriHandler provides links) { StatsPage(stats, asked::add) { asked += "back" } }
    }
    check()
  }

  private fun ComposeUiTest.scrollTo(key: String) = onNode(hasScrollToKeyAction()).performScrollToKey(key)

  @Test
  fun eachFigureIsReadWhole() {
    val stats = FakeStats()
    page(stats) {
      onNodeWithText("Dec 25 – 31").assertExists()
      onNodeWithContentDescription("Chapters: 37 chapters, 48% more than the 7 days before").assertExists()
      onNodeWithContentDescription("Streak: 5 days, best 11").assertExists()
      onNodeWithText("Month").performClick()
      assertEquals(listOf("opened", "show Month"), stats.asked)
      scrollTo("chapters")
      onNodeWithContentDescription("Tue: 12 chapters, 3 before").assertExists()
      scrollTo("genres")
      onNodeWithContentDescription("Drama: 1,500 chapters, 75% of chapters").assertExists()
    }
  }

  @Test
  fun theDaysShareTheChart() = page(FakeStats()) {
    scrollTo("chapters")
    val widths = week.bars.map { onNodeWithContentDescription(it.spoken).fetchSemanticsNode().size.width }
    assertTrue(widths.min() > 20 && widths.max() - widths.min() <= 1, "$widths")
  }

  @Test
  fun aRecentMangaAndAniListOpen() = page(FakeStats()) {
    scrollTo("manga-2")
    onNodeWithContentDescription("Harbor, Completed").performClick()
    scrollTo("anilist")
    onNodeWithText("Full stats on AniList").performClick()
    onNodeWithContentDescription("Back").performClick()
    assertEquals(listOf<Any>(2, "https://example.org/stats", "back"), asked)
  }

  @Test
  fun aFailureOffersToTryAgain() {
    val stats = FakeStats(StatsState())
    page(stats) {
      onNodeWithText("Couldn't load your reading").assertDoesNotExist()
      stats.state.value = StatsState(failed = true)
      onNodeWithText("Couldn't load your reading").assertExists()
      onAllNodesWithText("Try again")[0].performClick()
      assertEquals(listOf("opened", "retry"), stats.asked)
      onNodeWithText("Recently updated").assertDoesNotExist()
      stats.state.value = StatsState(genres = emptyList())
      onNodeWithText("No chapters read yet").assertExists()
    }
  }
}
