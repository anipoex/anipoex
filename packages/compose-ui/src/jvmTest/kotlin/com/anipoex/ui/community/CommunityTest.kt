package com.anipoex.ui.community

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.UriHandler
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.unit.dp
import com.anipoex.shared.community.Band
import com.anipoex.shared.community.Community
import com.anipoex.shared.community.Figure
import com.anipoex.shared.community.FigureKind
import com.anipoex.shared.community.Paged
import com.anipoex.shared.community.Share
import com.anipoex.shared.community.ThreadSort
import com.anipoex.shared.detail.MangaDetail
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.ui.detail.DetailModel
import com.anipoex.ui.detail.DetailPane
import com.anipoex.ui.detail.FakeSources
import com.anipoex.ui.detail.OneManga
import com.anipoex.ui.detail.OnePage
import com.anipoex.ui.downloads.FakeDownloads
import com.anipoex.ui.home.FakeSequels
import com.anipoex.ui.reader.FakeReader
import com.anipoex.ui.trackers.FakeTracker
import kotlin.math.abs
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

private val community =
  Community(
    listOf(Figure(FigureKind.Score, "72%", "Weighted score", "By votes", "weighted score 72 percent", Band.Fair)),
    listOf(Share(ListStatus.Reading, 0.6, "60%"), Share(ListStatus.Completed, 0.4, "40%")),
  )

@OptIn(ExperimentalTestApi::class)
class CommunityTest {
  private val reviews = FakeReviews()
  private val threads = FakeThreads()
  private val links = mutableListOf<String>()

  private fun app(width: Int = 412, community: Community? = null, check: ComposeUiTest.() -> Unit) = runComposeUiTest {
    val page = MangaDetail(1, "Name", null, null, null, null, null, null, null, null, emptyList(), emptyList(), null, 40, community)
    val model =
      DetailModel(
        OneManga(null),
        OnePage(page),
        reviews,
        threads,
        FakeOpenThread(),
        FakeSources(),
        FakeReader(),
        FakeDownloads(),
        FakeSequels(),
        FakeTracker(),
      ) { _, _ -> }
    val handler =
      object : UriHandler {
        override fun openUri(uri: String) {
          links += uri
        }
      }
    setContent {
      CompositionLocalProvider(LocalUriHandler provides handler) {
        Box(Modifier.requiredSize(width.dp, 700.dp)) {
          DetailPane(model, Panes(width, compact = true, manga = 1), 1) {}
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

  @Test
  fun theCoverOpensTheFigures() = app(community = community) {
    onNodeWithContentDescription("Cover").assertHasClickAction().performClick()
    waitForIdle()
    onNodeWithContentDescription("weighted score 72 percent").assertIsDisplayed()
    onNodeWithContentDescription("Readers: Reading 60%, Completed 40%").assertIsDisplayed()
  }

  @Test
  fun aCoverWithNoFiguresIsNotAButton() = app { onNodeWithContentDescription("Cover").assertDoesNotExist() }

  @Test
  fun changingTheTabKeepsThePlace() {
    reviews.state.value = Paged(List(30) { review(it) }, ended = true)
    threads.state.value = threads.state.value.copy(list = Paged(loading = true))
    app {
      onNode(hasScrollToIndexAction()).performScrollToIndex(1)
      val before = onNodeWithText("Reviews").getUnclippedBoundsInRoot().top
      tap("Discussions")
      val after = onNodeWithText("Reviews").getUnclippedBoundsInRoot().top
      assertTrue(abs((before - after).value) < 1, "$before, then $after")
    }
    assertEquals(listOf(1), threads.opened)
  }

  @Test
  fun theEndOfTheListLoadsMoreOnce() {
    reviews.state.value = Paged(List(30) { review(it) })
    app {
      tap("Reviews")
      assertEquals(emptyList(), reviews.asked)
      onNode(hasScrollToIndexAction()).performScrollToIndex(32)
      waitForIdle()
      assertEquals(listOf(false), reviews.asked)
    }
  }

  @Test
  fun aFailedPageOffersRetry() {
    reviews.state.value = Paged(listOf(review(1)), failed = true)
    app {
      tap("Reviews")
      onNode(hasScrollToIndexAction()).performScrollToNode(hasText("Couldn't load more reviews"))
      tap("Try again")
    }
    assertEquals(listOf(true), reviews.asked)
  }

  @Test
  fun noReviewsLinksToAniList() {
    app {
      tap("Reviews")
      onNode(hasScrollToIndexAction()).performScrollToNode(hasText("No reviews yet"))
      onNodeWithText("Open reviews on AniList").performScrollTo()
      tap("Open reviews on AniList")
    }
    assertEquals(listOf("https://anilist.co/manga/1/reviews"), links)
  }

  @Test
  fun aReviewOpensOnAniList() {
    reviews.state.value = Paged(listOf(review(1)), ended = true)
    app {
      tap("Reviews")
      onNodeWithContentDescription("Summary 1. By user-1, scored 80 out of 100, 12 found it helpful, opens on AniList")
        .performClick()
    }
    assertEquals(listOf("https://example.com/1"), links)
  }

  @Test
  fun theSortIsChosenFromItsMenu() {
    threads.state.value = threads.state.value.copy(list = Paged(listOf(thread(1, pinned = true)), ended = true))
    app {
      tap("Discussions")
      onNodeWithContentDescription("Thread 1, pinned", substring = true).assertIsDisplayed()
      onNodeWithContentDescription("Sort, Latest").performClick()
      waitForIdle()
      tap("Popular")
    }
    assertEquals(ThreadSort.Popular, threads.state.value.sort)
  }

  @Test
  fun theLastMangasThreadsNeverShow() {
    threads.state.value = threads.state.value.copy(manga = 2, list = Paged(listOf(thread(1)), ended = true))
    app {
      tap("Discussions")
      onNodeWithContentDescription("Thread 1", substring = true).assertDoesNotExist()
      threads.state.value = threads.state.value.copy(manga = 1)
      waitForIdle()
      onNodeWithContentDescription("Thread 1", substring = true).assertExists()
    }
  }

  @Test
  fun aWidePageHasTheListBesideTheFacts() {
    reviews.state.value = Paged(listOf(review(1)), ended = true)
    app(width = 900) {
      val facts = onNodeWithText("Add to list").getUnclippedBoundsInRoot()
      val list = onNodeWithText("Reviews").getUnclippedBoundsInRoot()
      assertTrue(list.left > facts.right, "$list, $facts")
    }
  }
}
