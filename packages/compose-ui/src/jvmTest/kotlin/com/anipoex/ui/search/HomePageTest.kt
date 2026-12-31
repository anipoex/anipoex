package com.anipoex.ui.search

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.click
import androidx.compose.ui.test.hasAnyDescendant
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasScrollToKeyAction
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performMouseInput
import androidx.compose.ui.test.performMultiModalInput
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performScrollToKey
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.rightClick
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.test.withKeyDown
import androidx.compose.ui.unit.dp
import com.anipoex.shared.community.Band
import com.anipoex.shared.community.Paged
import com.anipoex.shared.home.HomeSection
import com.anipoex.shared.home.ReadingCard
import com.anipoex.shared.home.SavedHomeLayout
import com.anipoex.shared.home.SectionId
import com.anipoex.shared.library.CardStats
import com.anipoex.shared.library.LibraryState
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.library.Publication
import com.anipoex.shared.library.SavedListOptions
import com.anipoex.shared.library.TitlePosition
import com.anipoex.shared.search.Country
import com.anipoex.shared.search.SearchFormat
import com.anipoex.shared.search.SearchParams
import com.anipoex.shared.search.SearchSort
import com.anipoex.shared.search.Span
import com.anipoex.shared.session.SessionState
import com.anipoex.shared.session.Viewer
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.TrackingForm
import com.anipoex.ui.Problems
import com.anipoex.ui.Shortcut
import com.anipoex.ui.community.FakeOpenThread
import com.anipoex.ui.detail.OneManga
import com.anipoex.ui.home.FakeHome
import com.anipoex.ui.home.FakeSequels
import com.anipoex.ui.home.HomeModel
import com.anipoex.ui.library.MangaCard
import com.anipoex.ui.library.NoMemory
import com.anipoex.ui.reader.FakeReader
import com.anipoex.ui.stats.FakeStats
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.test.StandardTestDispatcher

private val STATS = CardStats("72%", Band.Fair, "#12", rated = true, members = "338k")

private fun manga(id: Int) =
  MangaItem(id, "Manga $id", null, "#336699", null, "", "Spoken $id", null, stats = STATS)

@OptIn(ExperimentalTestApi::class)
class HomePageTest {
  private val search = FakeSearch(Paged((1..30).map(::manga)))
  private val streak = ReadingCard("3 days", "5 chapters this week", List(14) { it > 10 })
  private val home =
    FakeHome(HomeSection.Reading(streak), HomeSection.Genres(listOf("Drama")), HomeSection.Mangas(SectionId.New, listOf(manga(1)), null))
  private val library = OneManga(null)
  private val shortcuts = MutableSharedFlow<Shortcut>(extraBufferCapacity = 1)
  private var session by mutableStateOf<SessionState>(SessionState.SignedIn(Viewer(7, "Reader", null)))
  private var open by mutableStateOf<Int?>(null)

  private fun page(width: Int = 412, test: ComposeUiTest.() -> Unit) = runComposeUiTest(StandardTestDispatcher()) {
    val model = SearchModel(search, library, SavedListOptions(NoMemory()), shortcuts) {}
    val start = HomeModel(home, SavedHomeLayout(NoMemory()), FakeSequels(), FakeReader(), FakeStats())
    setContent {
      Box(Modifier.requiredSize(width.dp, 800.dp)) {
        HomePage(model, start, session, compact = width < 600, open, { open = it }) { panes, manga, onChange ->
          TextButton({ onChange(panes.back()) }) { Text("Detail of $manga") }
        }
        Problems(library, FakeOpenThread(), added = model.added)
      }
    }
    test()
  }

  private fun ComposeUiTest.field() = onNode(hasSetTextAction())

  /** Its chips scroll too, but hold no card. */
  private fun ComposeUiTest.grid() =
    onNode(hasScrollToIndexAction() and hasAnyDescendant(hasContentDescription("Spoken", substring = true)))

  private fun ComposeUiTest.type(text: String) {
    field().performClick()
    field().performTextReplacement(text)
    waitForIdle()
  }

  private fun ComposeUiTest.find(text: String) {
    type(text)
    field().performImeAction()
    waitForIdle()
  }

  @Test
  fun theStreakOpensStatsAndBackGoesTheWayItCame() = page {
    onNodeWithContentDescription(streak.spoken).performClick()
    onNode(hasScrollToKeyAction()).performScrollToKey("manga-2")
    onNodeWithContentDescription("Harbor, Completed").performClick()
    onNodeWithText("Detail of 2").performClick()
    onNodeWithContentDescription("Harbor, Completed").assertIsDisplayed()
    onNodeWithContentDescription("Back").performClick()
    onNodeWithContentDescription(streak.spoken).assertIsDisplayed()
  }

  @Test
  fun typingAsksNothing() = page {
    type("moon")
    onNodeWithText("Search “moon”").assertIsDisplayed()
    onNodeWithText("Moon River").assertIsDisplayed()
    onNodeWithText("Harbor").assertDoesNotExist()
    assertEquals(emptyList(), search.asked)
  }

  @Test
  fun submittingOpensTheResults() = page {
    find("moon")
    assertEquals(listOf(SearchParams("moon")), search.asked)
    onNodeWithContentDescription("Spoken 1").assertIsDisplayed()
    onNodeWithText("Search “moon”").assertDoesNotExist()
    field().assertTextContains("moon")
  }

  /** A mouse's press moves the focus out of the field before its click. */
  @Test
  fun aRecentSearchIsAskedAgain() = page {
    type("moon")
    onNodeWithText("Moon River").performMouseInput {
      moveTo(center)
      press()
      advanceEventTime(80)
      release()
    }
    waitForIdle()
    assertEquals(listOf(SearchParams("Moon River")), search.asked)
    field().assertTextContains("Moon River")
  }

  @Test
  fun clearForgetsTheRecentOnes() = page {
    type("moon")
    onNodeWithText("Clear").performClick()
    waitForIdle()
    onNodeWithText("Moon River").assertDoesNotExist()
    onNodeWithText("Search “moon”").assertIsDisplayed()
  }

  @Test
  fun emptyingTheFieldKeepsTheFilters() = page {
    search.open(SearchParams("moon", genre = "Drama"))
    waitForIdle()
    onNodeWithContentDescription("Clear search").performClick()
    waitForIdle()
    assertEquals(SearchParams(genre = "Drama"), search.asked.last())
  }

  @Test
  fun leavingTheFieldPutsTheSearchBack() = page {
    find("moon")
    type("sun")
    onNodeWithContentDescription("Close search").performClick()
    waitForIdle()
    field().assertTextContains("moon")
    assertEquals(1, search.asked.size)
  }

  @Test
  fun backLeavesTheResults() = page {
    find("moon")
    onNodeWithContentDescription("Back").performClick()
    waitForIdle()
    onNodeWithText("Drama", useUnmergedTree = true).performClick()
    waitForIdle()
    assertEquals(SearchParams(genre = "Drama"), search.asked.last())
  }

  @Test
  fun formatAndSortAreAskedAtOnce() = page {
    find("moon")
    onNodeWithText("One-shot").performClick()
    waitForIdle()
    assertEquals(SearchParams("moon", format = SearchFormat.OneShot), search.asked.last())
    val sort = hasContentDescription("Sort: Relevance")
    onAllNodes(hasScrollToNodeAction() and hasAnyDescendant(hasText("One-shot"))).onLast().performScrollToNode(sort)
    onNode(sort).performClick()
    waitForIdle()
    onNodeWithText("Trending").performClick()
    waitForIdle()
    assertEquals(SearchSort.Trending, search.asked.last().sort)
  }

  @Test
  fun theFiltersApplyAsTheSheetCloses() = page {
    find("moon")
    onNodeWithContentDescription("Filters").performScrollTo().performClick()
    waitForIdle()
    onNodeWithText("Hiatus").performScrollTo().performClick()
    onNodeWithContentDescription("South Korea").performScrollTo().performClick()
    waitForIdle()
    assertEquals(1, search.asked.size)
    onNodeWithText("Show results").performClick()
    waitForIdle()
    assertEquals(
      listOf(SearchParams("moon"), SearchParams("moon", status = Publication.Hiatus, country = Country.Korea)),
      search.asked,
    )
    onNodeWithContentDescription("Filters, 2 set").assertExists()
  }

  @Test
  fun aSheetWithNoChangeAsksNothing() = page {
    find("moon")
    onNodeWithContentDescription("Filters").performScrollTo().performClick()
    waitForIdle()
    onNodeWithText("Show results").performClick()
    waitForIdle()
    assertEquals(1, search.asked.size)
  }

  @Test
  fun aChipTakesItsFilterOff() = page {
    search.open(SearchParams(genre = "Drama", status = Publication.Releasing))
    waitForIdle()
    onNodeWithContentDescription("Remove Releasing").performClick()
    waitForIdle()
    assertEquals(SearchParams(genre = "Drama"), search.asked.last())
  }

  @Test
  fun aNewSearchStartsAtTheTop() = page {
    find("moon")
    grid().performScrollToIndex(20)
    find("sun")
    onNodeWithContentDescription("Spoken 1").assertIsDisplayed()
  }

  @Test
  fun backFromAMangaReturnsToTheSamePlace() = listOf(412, 1_000).forEach { width ->
    open = null
    search.close()
    page(width) {
      find("moon")
      grid().performScrollToIndex(28)
      onNodeWithContentDescription("Spoken 28").performClick()
      waitForIdle()
      onNodeWithText("Detail of 28").performClick()
      waitForIdle()
      assertEquals(null, open)
      onNodeWithContentDescription("Spoken 28").assertIsDisplayed()
    }
  }

  @Test
  fun anotherAccountFindsNoMangaOpen() = page {
    find("moon")
    onNodeWithContentDescription("Spoken 2").performClick()
    waitForIdle()
    search.close()
    waitForIdle()
    assertEquals(null, open)
    onNodeWithText("Detail of 2").assertDoesNotExist()
  }

  @Test
  fun itsTabGoesBackToTheStart() = page {
    find("moon")
    onNodeWithContentDescription("Spoken 2").performClick()
    waitForIdle()
    shortcuts.tryEmit(Shortcut.Tab)
    waitForIdle()
    onNodeWithText("Browse by genre").assertIsDisplayed()
  }

  @Test
  fun theShortcutGoesToTheField() = page {
    shortcuts.tryEmit(Shortcut.Find)
    waitForIdle()
    field().assertIsFocused()
  }

  @Test
  fun theEndAsksForMoreAndSaysWhenItWaits() = page {
    search.found = Paged((1..4).map(::manga))
    find("moon")
    assertEquals(false, search.pages.first())
    search.found = Paged((1..4).map(::manga), paused = true)
    find("sun")
    onNodeWithText("Load more").performScrollTo().performClick()
    assertEquals(true, search.pages.last())
  }

  /** Each page costs one of the few requests a minute that AniList allows. */
  @Test
  fun aPageThatArrivesDoesNotAskForTheNextOne() = page {
    find("moon")
    search.pages.clear()
    search.grows = true
    grid().performScrollToIndex(31)
    waitForIdle()
    assertEquals(60, search.state.value.found.items.size)
    assertEquals(listOf(false), search.pages)
  }

  @Test
  fun nothingFoundSaysWhatFor() = page {
    search.found = Paged(ended = true)
    find("moon")
    onNodeWithText("No manga match “moon”.").assertIsDisplayed()
    search.open(SearchParams(genre = "Drama"))
    waitForIdle()
    onNodeWithText("No manga match these filters.").assertIsDisplayed()
  }

  @Test
  fun aFailureOffersToTryAgain() = page {
    search.found = Paged(failed = true)
    find("moon")
    onNodeWithText("Couldn't search AniList").assertIsDisplayed()
    onNodeWithText("Retry").performClick()
    assertEquals(listOf(true), search.pages)
  }

  @Test
  fun aCardOffersToAddOnlyWhatIsNotListed() = page {
    find("moon")
    onNodeWithContentDescription("Spoken 1").performMouseInput { rightClick() }
    waitForIdle()
    onNodeWithText("Select").assertDoesNotExist()
    onNodeWithText("Add to Planning").performClick()
    waitForIdle()
    assertEquals(TrackingForm(status = ListStatus.Planning), library.form)
    onNodeWithContentDescription("Spoken 1").performMouseInput { rightClick() }
    waitForIdle()
    onNodeWithText("Add to Planning").assertDoesNotExist()
    onNodeWithText("Open on AniList").assertExists()
  }

  @Test
  fun whatIsAddedCanBeUndone() = page {
    find("moon")
    onNodeWithContentDescription("Spoken 1").performMouseInput { rightClick() }
    waitForIdle()
    onNodeWithText("Add to Planning").performClick()
    waitForIdle()
    onNodeWithText("Added to Planning").assertIsDisplayed()
    onNodeWithText("Undo").performClick()
    waitForIdle()
    assertTrue(library.removed)
  }

  /** Nothing is selected in the catalog. */
  @Test
  fun aClickWithControlOpensTheManga() = page {
    find("moon")
    onNodeWithContentDescription("Spoken 1").performMultiModalInput {
      key { withKeyDown(Key.CtrlLeft) { this@performMultiModalInput.mouse { click() } } }
    }
    waitForIdle()
    assertEquals(1, open)
  }

  @Test
  fun aRangeIsReadInItsOwnUnits() = page {
    search.open(SearchParams("moon", years = Span(2012, null)))
    waitForIdle()
    onNodeWithContentDescription("Filters, 1 set").performScrollTo().performClick()
    waitForIdle()
    onNodeWithContentDescription("Years from", useUnmergedTree = true)
      .assert(SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, "2012"))
  }

  /** It could be there already, and adding it would lose its status. */
  @Test
  fun nothingIsAddedBeforeTheListsLoad() = page {
    library.state.value = LibraryState(loading = true)
    find("moon")
    onNodeWithContentDescription("Spoken 1").performMouseInput { rightClick() }
    waitForIdle()
    onNodeWithText("Open on AniList").assertExists()
    onNodeWithText("Add to Planning").assertDoesNotExist()
  }

  @Test
  fun aMangaOpenedFromHomeClosesByItself() = page {
    onNodeWithContentDescription("Spoken 1").performScrollTo().performClick()
    waitForIdle()
    onNodeWithText("Detail of 1").performClick()
    waitForIdle()
    assertEquals(null, open)
    onNodeWithText("New this year").assertIsDisplayed()
    onNodeWithContentDescription("Spoken 1").performClick()
    waitForIdle()
    shortcuts.tryEmit(Shortcut.Tab)
    waitForIdle()
    assertEquals(null, open)
  }

  @Test
  fun recommendationsAreTheirOwnSearch() = page {
    find("moon")
    onNodeWithText("For you").performClick()
    waitForIdle()
    assertEquals(SearchParams("moon", recommended = true), search.asked.last())
    search.found = Paged(ended = true)
    search.open(SearchParams("moon", recommended = true))
    waitForIdle()
    onNodeWithText("None match “moon”. Try other words or filters.").assertIsDisplayed()
    onNodeWithText("Search AniList").performClick()
    waitForIdle()
    assertEquals(SearchParams("moon"), search.asked.last())
    search.open(SearchParams(recommended = true))
    waitForIdle()
    onNodeWithText("Nothing to suggest yet").assertIsDisplayed()
  }

  @Test
  fun signedOutThereIsOnlyTheWayIn() = page {
    session = SessionState.SignedOut()
    waitForIdle()
    onNodeWithText("Sign in").assertIsDisplayed()
    field().assertDoesNotExist()
  }

  /** The card's own words are one sentence, so its parts are looked for unmerged. */
  @Test
  fun theCardShowsReadersInsteadOfProgress() {
    assertEquals(setOf("72%", "#12", "338k", "Manga 1"), shown(200, dense = false))
    assertEquals(setOf("72", "#12", "338k", "Manga 1"), shown(200, dense = true))
    assertEquals(setOf("72%", "#12", "338k", "Manga 1"), shown(96, dense = false), "the rank without its icon")
    assertEquals(setOf("72%", "338k", "Manga 1"), shown(84, dense = false), "the rank gives way")
  }

  @Test
  fun aCardWithoutFiguresSaysSo() {
    val bare = manga(1).copy(stats = CardStats(null, null, null, rated = false, members = null))
    assertEquals(setOf("–", "Manga 1"), shown(200, dense = false, bare))
  }

  private fun shown(width: Int, dense: Boolean, manga: MangaItem = manga(1)): Set<String> {
    var found = emptySet<String>()
    runComposeUiTest {
      setContent {
        Box(Modifier.requiredSize(width.dp, 500.dp)) { MangaCard(manga, TitlePosition.Split, null, dense = dense) {} }
      }
      found =
        listOf("72%", "72", "#12", "338k", "–", "Manga 1")
          .filter { text ->
            onAllNodesWithText(text, useUnmergedTree = true).fetchSemanticsNodes().any { it.layoutInfo.isPlaced }
          }
          .toSet()
    }
    return found
  }
}
