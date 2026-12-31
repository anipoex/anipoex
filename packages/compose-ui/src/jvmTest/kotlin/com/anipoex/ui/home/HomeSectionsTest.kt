package com.anipoex.ui.home

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isToggleable
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performMouseInput
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.rightClick
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.unit.dp
import com.anipoex.shared.Ago
import com.anipoex.shared.community.Paged
import com.anipoex.shared.detail.SeasonCard
import com.anipoex.shared.home.ContinueCard
import com.anipoex.shared.home.HomeSection
import com.anipoex.shared.home.HomeState
import com.anipoex.shared.home.ReadNextCard
import com.anipoex.shared.home.ReadingCard
import com.anipoex.shared.home.SavedHomeLayout
import com.anipoex.shared.home.SectionId
import com.anipoex.shared.library.LibraryState
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.library.SavedListOptions
import com.anipoex.shared.search.SearchParams
import com.anipoex.shared.sources.ChapterRow
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.TrackingForm
import com.anipoex.ui.Problems
import com.anipoex.ui.community.FakeOpenThread
import com.anipoex.ui.detail.OneManga
import com.anipoex.ui.library.NoMemory
import com.anipoex.ui.reader.FakeReader
import com.anipoex.ui.search.FakeSearch
import com.anipoex.ui.search.SearchModel
import com.anipoex.ui.stats.FakeStats
import kotlin.coroutines.CoroutineContext
import kotlin.coroutines.EmptyCoroutineContext
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.test.StandardTestDispatcher

private fun manga(id: Int) = MangaItem(id, "Manga $id", null, "#336699", null, "c.4", "Spoken $id", null)

private fun row(number: Int) = ChapterRow("/$number", number.toDouble(), "Chapter $number", "", null, null)

@OptIn(ExperimentalTestApi::class)
class HomeSectionsTest {
  private val search = FakeSearch(Paged())
  private val library = OneManga(null)
  private val reader = FakeReader()
  private val sequels = FakeSequels()
  private val layout = SavedHomeLayout(NoMemory())
  private val opened = mutableListOf<Int>()

  private fun shows(
    home: FakeHome,
    width: Int = 412,
    /** With a dispatcher of the test's, `delay` follows its clock. */
    effects: CoroutineContext = EmptyCoroutineContext,
    test: ComposeUiTest.() -> Unit,
  ) = runComposeUiTest(effects) {
    val model = SearchModel(search, library, SavedListOptions(NoMemory()), emptyFlow()) {}
    setContent {
      Box(Modifier.requiredSize(width.dp, 800.dp)) {
        HomeSections(HomeModel(home, layout, sequels, reader, FakeStats()), model, rememberLazyListState(), { opened += 0 }) {
          opened += it
        }
        Problems(library, FakeOpenThread(), added = model.added)
      }
    }
    waitForIdle()
    test()
  }

  private fun ComposeUiTest.tap(text: String) {
    onNodeWithText(text).performClick()
    waitForIdle()
  }

  private fun ComposeUiTest.menu(spoken: String) {
    onNodeWithContentDescription(spoken).performMouseInput { rightClick() }
    waitForIdle()
  }

  @Test
  fun aContinueCardOpensItsChapter() {
    val readable = ContinueCard(manga(1), row(5))
    shows(FakeHome(HomeSection.Continue(listOf(readable, ContinueCard(manga(2), null))))) {
      onNodeWithContentDescription(readable.spoken).performClick()
      waitForIdle()
      assertEquals(listOf("open 1 /5"), reader.asked)
      assertEquals(emptyList(), opened)
      // Nothing of it is known to read.
      onNodeWithContentDescription("Spoken 2, open details").performClick()
      assertEquals(listOf(2), opened)
      menu(readable.spoken)
      tap("Open details")
      assertEquals(listOf(2, 1), opened)
    }
  }

  @Test
  fun aChapterThatIsGoneOpensThePage() {
    reader.has = false
    val card = ContinueCard(manga(1), row(5))
    shows(FakeHome(HomeSection.Continue(listOf(card)))) {
      onNodeWithContentDescription(card.spoken).performClick()
      waitForIdle()
      assertEquals(listOf(1), opened)
    }
  }

  @Test
  fun seeAllAndGenresAreSearches() {
    val more = SearchParams(text = "", genre = "New")
    shows(FakeHome(HomeSection.Mangas(SectionId.New, listOf(manga(1)), more), HomeSection.Genres(listOf("Drama")))) {
      onNodeWithContentDescription("See all: New this year").performClick()
      onNodeWithContentDescription("Drama").performClick()
      assertEquals(listOf(more, SearchParams(genre = "Drama")), search.asked)
    }
  }

  @Test
  fun aSuggestionIsPlannedAndUndone() {
    val card = ReadNextCard(manga(1), "214 agree")
    shows(FakeHome(HomeSection.ReadNext(listOf(card), SearchParams(recommended = true), "Rate what you read"))) {
      onNodeWithText("Rate what you read").assertIsDisplayed()
      onNodeWithContentDescription("Add Manga 1 to Planning").performClick()
      waitForIdle()
      assertEquals(TrackingForm(status = ListStatus.Planning), library.form)
      tap("Undo")
      assertTrue(library.removed)
      onNodeWithContentDescription("Spoken 1, 214 agree").performClick()
      assertEquals(listOf(1), opened)
    }
  }

  @Test
  fun nothingIsAddedToListsThatDidNotLoad() {
    library.state.value = LibraryState(failed = true)
    val card = ReadNextCard(manga(1), "Top rated in 2026")
    shows(FakeHome(HomeSection.ReadNext(listOf(card), SearchParams(), null))) {
      onNodeWithContentDescription("Spoken 1, Top rated in 2026").assertExists()
      onNodeWithText("Add to Planning").assertDoesNotExist()
    }
  }

  @Test
  fun aSeasonIsHiddenAndBroughtBack() {
    shows(FakeHome(HomeSection.Seasons(listOf(SeasonCard(manga(2), 1, "Manga 1"))))) {
      menu("Spoken 2")
      tap("Open Manga 1")
      assertEquals(listOf(1), opened)
      menu("Spoken 2")
      tap("Not interested")
      onNodeWithText("Won't suggest it again").assertIsDisplayed()
      tap("Undo")
      assertEquals(listOf("hide 2", "show [2]"), sequels.asked)
    }
  }

  private fun trending() = FakeHome(HomeSection.Mangas(SectionId.Trending, (1..10).map(::manga), SearchParams()))

  @Test
  fun trendingMovesOnByItself() {
    shows(trending(), effects = StandardTestDispatcher()) {
      val before = onNodeWithContentDescription("#2 trending, Manga 2").getUnclippedBoundsInRoot().left
      mainClock.advanceTimeBy(7_000)
      val after = onNodeWithContentDescription("#2 trending, Manga 2").getUnclippedBoundsInRoot().left
      assertTrue(after < before, "$after is not before $before")
      onNodeWithContentDescription("#2 trending, Manga 2").performClick()
      assertEquals(listOf(2), opened)
    }
  }

  @Test
  fun trendingWaitsUnderAMouse() {
    shows(trending(), effects = StandardTestDispatcher()) {
      val second = onNodeWithContentDescription("#2 trending, Manga 2")
      onNodeWithContentDescription("#1 trending, Manga 1").performMouseInput { moveTo(center) }
      val before = second.getUnclippedBoundsInRoot().left
      mainClock.advanceTimeBy(20_000)
      assertEquals(before, second.getUnclippedBoundsInRoot().left)
    }
  }

  @Test
  fun whatOthersReadAndTheStreakAreOneSentence() {
    val card = ReadingCard("3 days", "5 chapters this week", List(14) { it > 10 })
    shows(FakeHome(HomeSection.Reading(card))) {
      onNodeWithContentDescription(card.spoken).assertIsDisplayed().performClick()
      assertEquals(listOf(0), opened)
    }
  }

  @Test
  fun aFailureOffersToTryAgain() {
    val home = FakeHome()
    home.state.value = HomeState(failed = true)
    shows(home) {
      assertEquals(listOf("opened"), home.asked)
      tap("Try again")
      assertEquals(listOf("opened", "retry"), home.asked)
      home.state.value = HomeState(failed = true, retrying = true)
      onNodeWithText("Trying again…").assertExists()
    }
  }

  @Test
  fun aSectionOnItsWayKeepsItsPlace() =
    shows(FakeHome(HomeSection.Waiting(SectionId.New))) {
      onNodeWithText("New this year").assertIsDisplayed()
      onNodeWithContentDescription("Loading New this year").assertIsDisplayed()
    }

  @Test
  fun aWideWindowPutsGenresAside() {
    val new = HomeSection.Mangas(SectionId.New, (1..30).map(::manga), null)
    shows(FakeHome(HomeSection.Genres(listOf("Drama")), new), width = 1_200) {
      assertTrue(onNodeWithText("Browse by genre").getUnclippedBoundsInRoot().left > 800.dp)
      assertEquals(
        onNodeWithText("Browse by genre").getUnclippedBoundsInRoot().top,
        onNodeWithText("New this year").getUnclippedBoundsInRoot().top,
      )
      // A mouse has no way to scroll a row sideways.
      onNodeWithContentDescription("Previous in New this year").assertIsNotEnabled()
      onNodeWithContentDescription("Next in New this year").performClick()
      waitForIdle()
      onNodeWithContentDescription("Spoken 1").assertDoesNotExist()
    }
  }

  @Test
  fun theLayoutChangesInItsSheet() =
    shows(FakeHome()) {
      tap("Customize home")
      tap("Discover")
      assertEquals(SectionId.Trending, layout.state.value.visible.first())
      onNodeWithText("Only the catalog: trends, genres and new releases.").assertExists()
      val trending = hasText("Trending now") and isToggleable()
      onNode(trending).assertIsOn().performClick()
      waitForIdle()
      onNode(trending).assertIsOff()
      assertEquals(SectionId.Releasing, layout.state.value.visible.first())
      onNodeWithContentDescription("Move Popular releasing").performClick()
      waitForIdle()
      tap("Move down")
      assertEquals(SectionId.Genres, layout.state.value.visible.first())
    }

  @Test
  fun withNothingOnItSaysHowToTurnItOn() {
    layout.state.value.on.forEach(layout::toggle)
    shows(FakeHome()) {
      onNodeWithText("Nothing on Home").assertIsDisplayed()
      tap("Customize home")
      onNodeWithText("Home layout").assertExists()
    }
  }
}
