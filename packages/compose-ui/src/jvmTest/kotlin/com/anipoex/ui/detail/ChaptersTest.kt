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
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.click
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isDialog
import androidx.compose.ui.test.longClick
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performMouseInput
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.runSkikoComposeUiTest
import androidx.compose.ui.test.swipeDown
import com.anipoex.shared.downloads.DownloadAction
import com.anipoex.shared.downloads.DownloadPick
import com.anipoex.shared.downloads.DownloadStatus
import com.anipoex.shared.downloads.DownloadsState
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.reader.Resume
import com.anipoex.shared.sources.Notice
import com.anipoex.shared.sources.Rail
import com.anipoex.shared.sources.RailCard
import com.anipoex.shared.sources.Remedy
import com.anipoex.shared.sources.Said
import com.anipoex.shared.sources.ScanProgress
import com.anipoex.shared.sources.TitleQuery
import com.anipoex.ui.Problems
import com.anipoex.ui.community.FakeOpenThread
import com.anipoex.ui.community.FakeReviews
import com.anipoex.ui.community.FakeThreads
import com.anipoex.ui.downloads.FakeDownloads
import com.anipoex.ui.home.FakeSequels
import com.anipoex.ui.reader.FakeReader
import com.anipoex.ui.trackers.FakeTracker
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

@OptIn(ExperimentalTestApi::class)
class ChaptersTest {
  private val sources = FakeSources()
  private val details = OnePage()
  private val reader = FakeReader()
  private val downloads = FakeDownloads()
  private val links = mutableListOf<String>()

  private fun app(width: Int = 412, check: ComposeUiTest.() -> Unit) = runSkikoComposeUiTest(Size(width.toFloat(), 1600f)) {
    val library = OneManga(null)
    val thread = FakeOpenThread()
    val model =
      DetailModel(
        library,
        details,
        FakeReviews(),
        FakeThreads(),
        thread,
        sources,
        reader,
        downloads,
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
        Box(Modifier.fillMaxSize()) {
          DetailPane(model, Panes(width, compact = true, manga = 1), 1) {}
          Problems(library, thread, sources = sources, messages = model.messages)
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
    assertEquals(listOf("choose A", "stop titles all"), sources.asked)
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

  private fun ComposeUiTest.rowMenu(source: String) {
    onNode(hasContentDescription(source, substring = true)).performMouseInput { click(button = MouseButton.Secondary) }
    waitForIdle()
  }

  @Test
  fun everySourceIsScannedFromTheTop() = app {
    tap("Source")
    onNodeWithContentDescription("Scan all sources").performClick()
    sources.state.value = sources.state.value.copy(scan = ScanProgress(3, 12), busy = true)
    waitForIdle()
    onNodeWithText("Scanning 3 of 12").assertIsDisplayed()
    onNodeWithContentDescription("Scan all sources").assertDoesNotExist()
    assertEquals(listOf("scan"), sources.asked)
  }

  @Test
  fun aSourceIsRescannedStoppedAndExcluded() = app {
    tap("Source")
    rowMenu("Source A, EN")
    tap("Rescan")
    rowMenu("Source A, EN")
    tap("Exclude…")
    tap("Wrong chapter numbers")
    sources.state.value = sources.state.value.run { copy(sources = sources.map { it.copy(scanning = true) }) }
    waitForIdle()
    rowMenu("Source A, EN")
    tap("Stop scanning")
    assertEquals(listOf("rescan A", "exclude A Numbers", "stop A"), sources.asked)
  }

  @Test
  fun theErrorOffersToAskAgain() = app {
    tap("Source")
    rowMenu("Source B, EN")
    tap("See error")
    tap("Rescan")
    onNodeWithText("Couldn't read Source B").assertDoesNotExist()
    assertEquals(listOf("rescan B"), sources.asked)
  }

  @Test
  fun anExcludedSourceComesBack() {
    sources.exclude()
    app {
      tap("Source")
      onNodeWithText("Sources (3)").assertIsDisplayed()
      onNodeWithText("Excluded (1)").assertIsDisplayed()
      tap("Include")
      rowMenu("Source C, EN, no match, excluded by a scan")
      onNodeWithText("Open website").assertDoesNotExist()
      onNodeWithContentDescription("Excluded sources actions").assertExists()
      assertEquals(listOf("include C"), sources.asked)
    }
  }

  @Test
  fun resettingTheExclusionsIsConfirmed() {
    sources.exclude()
    app {
      tap("Source")
      onNodeWithContentDescription("Excluded sources actions").performClick()
      tap("Retry auto-excluded")
      onNodeWithContentDescription("Excluded sources actions").performClick()
      tap("Reset all")
      onNodeWithText("Reset exclusions?").assertIsDisplayed()
      assertEquals(listOf("retry"), sources.asked)
      tap("Reset")
      assertEquals(listOf("retry", "reset"), sources.asked)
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
  fun aPickIsUndoneFromTheOpenSheet() = app {
    tap("Source")
    sources.switched.tryEmit(Said("Now reading from Source B", "Undo pick"))
    waitForIdle()
    onNode(hasText("Undo pick") and hasAnyAncestor(isDialog())).performClick()
    waitForIdle()
    assertEquals(listOf("undo"), sources.asked)
    sources.switched.tryEmit(Said("Now reading from Source A", "Undo pick"))
    waitForIdle()
    onNodeWithContentDescription("Close").performClick()
    waitForIdle()
    onNodeWithText("Now reading from Source A").assertIsDisplayed()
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

  private fun ComposeUiTest.press(label: String) {
    onNodeWithContentDescription(label).performClick()
    waitForIdle()
  }

  @Test
  fun theHeaderSearchesAPresetAndStops() = app {
    tap("Source")
    press("Search titles")
    tap("Search all (2)")
    sources.search()
    waitForIdle()
    press("Search titles")
    onNodeWithText("Add all (+1)").assertIsDisplayed()
    tap("Stop searching (1)")
    assertEquals(listOf("search A, B", "stop titles all"), sources.asked)
  }

  @Test
  fun aRowSearchesItsOwnSource() = app {
    tap("Source")
    val row = onNode(hasContentDescription("Source A, EN", substring = true))
    row.performMouseInput { click(button = MouseButton.Secondary) }
    waitForIdle()
    tap("Search on Source A")
    sources.search()
    waitForIdle()
    row.performMouseInput { click(button = MouseButton.Secondary) }
    waitForIdle()
    tap("Stop searching Source A")
    assertEquals(listOf("search A", "stop titles A"), sources.asked)
  }

  @Test
  fun theFieldHoldsTheTitleWhileSearching() = app {
    tap("Source")
    onNodeWithText("Search sources").assertIsDisplayed()
    sources.search()
    waitForIdle()
    val field = onNode(hasSetTextAction())
    field.assertTextContains("One")
    field.performTextReplacement("Uno")
    field.performImeAction()
    press("AniList titles")
    tap("Hitotsu")
    assertEquals(listOf("title Uno", "title Hitotsu"), sources.asked)
    field.assertTextContains("Hitotsu")
  }

  @Test
  fun leavingTheFieldPutsTheSearchedTitleBack() = app {
    tap("Source")
    sources.search()
    waitForIdle()
    val field = onNode(hasSetTextAction())
    field.performClick()
    field.performTextReplacement("Un")
    onNodeWithContentDescription("Close search").performClick()
    field.assertTextContains("One")
  }

  @Test
  fun aResultBecomesTheMatchAndTheMatchIsRemoved() = app {
    tap("Source")
    sources.search()
    waitForIdle()
    press("Uno, similar title")
    onNodeWithText("Remove match").assertDoesNotExist()
    tap("Use as match")
    press("One, current match")
    onNodeWithText("Use as match").assertDoesNotExist()
    tap("Remove match")
    press("Uno, similar title")
    tap("Open website")
    assertEquals(listOf("match A /uno", "unmatch A"), sources.asked)
    assertEquals(listOf("https://example.org/A/uno"), links)
  }

  @Test
  fun aMatchFoundBySearchingCannotBeRemoved() = app {
    tap("Source")
    sources.search(removable = false)
    waitForIdle()
    press("One, current match")
    onNodeWithText("Open website").assertIsDisplayed()
    onNodeWithText("Remove match").assertDoesNotExist()
  }

  @Test
  fun matchActionsWaitForTheScan() = app {
    tap("Source")
    sources.search(scanning = true)
    waitForIdle()
    press("Uno, similar title")
    onNodeWithText("Use as match").assertIsNotEnabled()
  }

  @Test
  fun aSourceThatFailsIsSearchedAgain() = app {
    tap("Source")
    val (a, b) = sources.state.value.sources
    sources.state.value =
      sources.state.value.copy(
        sources = listOf(a.copy(rail = Rail(failed = true)), b.copy(rail = Rail(empty = true))),
        title = TitleQuery("One", listOf("One")),
      )
    waitForIdle()
    onNodeWithText("No results").assertIsDisplayed()
    tap("Retry")
    assertEquals(listOf("search A"), sources.asked)
  }

  @Test
  fun theNextPageLoadsAsItsCardShows() = app {
    tap("Source")
    val (a, b) = sources.state.value.sources
    fun show(count: Int, more: Boolean) {
      val cards = List(count) { RailCard("/$it", "Page $it", null) }
      sources.state.value =
        sources.state.value.copy(
          sources = listOf(a.copy(rail = Rail(cards, more = more)), b),
          title = TitleQuery("One", listOf("One")),
        )
    }
    show(1, more = true)
    waitForIdle()
    // There is room left for another page.
    show(2, more = true)
    waitForIdle()
    assertEquals(listOf("more A", "more A"), sources.asked)
    show(3, more = false)
    waitForIdle()
    onNodeWithContentDescription("More").assertDoesNotExist()
  }

  @Test
  fun noMatchOffersToSearchThatSource() {
    sources.choose("A")
    sources.state.value =
      sources.state.value.copy(
        chapters = emptyList(),
        notice = Notice("No match", "This title wasn't found in Source A.", Remedy.Another, "Search on Source A"),
      )
    app {
      tap("Search on Source A")
      onNodeWithText("Sources (2)").assertIsDisplayed()
      assertEquals(listOf("choose A", "search A"), sources.asked)
    }
  }

  @Test
  fun closingTheSheetEndsTheSearch() = app {
    tap("Source")
    sources.search()
    waitForIdle()
    press("Close")
    assertEquals(listOf("stop titles all"), sources.asked)
  }

  private fun numberingOn(check: ComposeUiTest.() -> Unit) {
    sources.choose("A")
    sources.numberOn()
    sources.asked.clear()
    app(check = check)
  }

  @Test
  fun seasonGroupsStartClosedAndOpen() = numberingOn {
    onNodeWithText("Chapter 14").assertDoesNotExist()
    onNodeWithText("Chapter 10").assertDoesNotExist()
    val next = onNodeWithText("Next season").fetchSemanticsNode().positionInRoot.y
    val own = onNodeWithText("Chapter 3").fetchSemanticsNode().positionInRoot.y
    val earlier = onNodeWithText("Earlier seasons").fetchSemanticsNode().positionInRoot.y
    assertTrue(next < own && own < earlier)
    tap("Earlier seasons")
    onNodeWithText("Chapter 10").assertIsDisplayed()
    // Chapter 1, and both of the season before.
    assertEquals(3, onAllNodesWithContentDescription("Read").fetchSemanticsNodes().size)
    tap("Next season")
    onNodeWithText("Chapter 14").assertIsDisplayed()
    assertEquals(3, onAllNodesWithContentDescription("Read").fetchSemanticsNodes().size)
    tap("Earlier seasons")
    onNodeWithText("Chapter 10").assertDoesNotExist()
  }

  @Test
  fun theSheetSaysWhereTheSeasonStarts() = numberingOn {
    tap("Source A")
    onNodeWithText("· only earlier seasons", useUnmergedTree = true).assertExists()
    tap("This season starts at chapter 11")
    onNodeWithText("Some sources keep counting.", substring = true).assertIsDisplayed()
  }

  @Test
  fun theOffsetIsOfferedOnlyWhereItCanChange() = numberingOn {
    tap("Source A")
    rowMenu("Source A, EN")
    tap("Chapter offset…")
    onNodeWithText("Chapter offset").assertIsDisplayed()
    onNodeWithText("OK").assertIsNotEnabled()
    tap("Cancel")
    onNodeWithText("Chapter offset").assertDoesNotExist()
    rowMenu("Source B, EN")
    onNodeWithText("Rescan").assertIsDisplayed()
    onNodeWithText("Chapter offset…").assertDoesNotExist()
  }

  @Test
  fun aStepOffAutomaticIsSetByYou() = numberingOn {
    menu()
    tap("Chapter offset…")
    onNodeWithText("Automatic: numbering continues from Zero (10 chapters).", substring = true).assertIsDisplayed()
    onNodeWithText("Use automatic (10)").assertDoesNotExist()
    press("One chapter more")
    onNodeWithText("Set by you. Chapter 12 here is chapter 1 on AniList.").assertIsDisplayed()
    val field = onNodeWithContentDescription("Chapters before this season")
    field.performTextReplacement("")
    onNodeWithText("OK").assertIsNotEnabled()
    field.performTextReplacement("4")
    tap("OK")
    assertEquals(listOf("offset A 4"), sources.asked)
    onNodeWithText("Chapter offset").assertDoesNotExist()
  }

  @Test
  fun useAutomaticGoesBack() = numberingOn {
    sources.ownOffset = 4
    menu()
    tap("Chapter offset…")
    onNodeWithText("Set by you.", substring = true).assertIsDisplayed()
    onNodeWithText("OK").assertIsNotEnabled()
    tap("Use automatic (10)")
    onNodeWithText("Automatic:", substring = true).assertIsDisplayed()
    tap("OK")
    assertEquals(listOf("offset A null"), sources.asked)
  }

  private fun resume(label: String = "Continue", chapter: Int? = 2, page: String? = null) {
    val row = chapter?.let { at -> sources.state.value.chapters.find { it.id == "/$at" } }
    reader.resume.value =
      Resume(label, "$label, chapter $chapter", chapter?.let { "c.$it" }, row, row?.id.takeIf { page != null }, page)
  }

  @Test
  fun continueOpensItsChapter() {
    sources.switchTo("A")
    resume()
    app {
      onNodeWithText("c.2", useUnmergedTree = true).assertIsDisplayed()
      onNodeWithContentDescription("Continue, chapter 2").performClick()
    }
    assertEquals(listOf("open /2"), reader.asked)
  }

  @Test
  fun withoutASourceTheButtonChoosesOne() {
    resume("Pick a source", null)
    app {
      onNodeWithContentDescription("Pick a source, chapter null").performClick()
      waitForIdle()
      onNodeWithText("Sources (2)").assertExists()
    }
    assertEquals(emptyList<String>(), reader.asked)
  }

  @Test
  fun aRowOpensAndTheNextOneSaysSo() {
    sources.switchTo("A")
    resume()
    app {
      onNode(hasText("Next") and hasText("Chapter 2")).assertExists()
      onNodeWithText("Chapter 3").performClick()
    }
    assertEquals(listOf("open /3"), reader.asked)
  }

  @Test
  fun theRowBeingReadSaysItsPageAndCanForgetIt() {
    sources.switchTo("A")
    resume(page = "Page 8 of 40")
    app {
      onNodeWithText("Sep 2, 2025 · Page 8 of 40").performTouchInput { longClick() }
      waitForIdle()
      onNodeWithText("Clear page progress").performClick()
      waitForIdle()
      onNodeWithText("Chapter 3").performTouchInput { longClick() }
      waitForIdle()
      onNodeWithText("Clear page progress").assertDoesNotExist()
    }
    assertEquals("clearPage", reader.asked.first())
  }

  @Test
  fun aChaptersButtonDoesWhatComesNext() {
    sources.choose("A")
    app {
      press("Download Chapter 3")
      downloads.mark("/3", DownloadStatus.Running)
      downloads.mark("/2", DownloadStatus.Paused, done = 0.5)
      downloads.mark("/1", DownloadStatus.Failed, problem = "Page 2 of 9: Gone")
      waitForIdle()
      press("Downloading Chapter 3")
      press("Download paused: Chapter 2")
      press("Download failed: Chapter 1")
      assertEquals(listOf("Download /3", "Pause /3", "Resume /2", "Retry /1"), downloads.asked)
      assertEquals(emptyList<String>(), reader.asked)
      onNodeWithText("Chapter 1").performTouchInput { longClick() }
      waitForIdle()
      onNodeWithText("Page 2 of 9: Gone").assertIsDisplayed()
      onNodeWithText("Cancel all downloads").performClick()
      waitForIdle()
      assertEquals("CancelAll", downloads.asked.last())
    }
  }

  @Test
  fun aDownloadedChaptersButtonOpensItsMenu() {
    sources.choose("A")
    downloads.mark("/3", DownloadStatus.Here)
    app {
      press("Downloaded: Chapter 3")
      onNodeWithText("Delete all downloads").assertIsDisplayed()
      tap("Delete download")
      assertEquals(listOf("Delete /3"), downloads.asked)
    }
  }

  @Test
  fun theMangasMenuHasThePicks() {
    sources.choose("A")
    downloads.state.value =
      DownloadsState(picks = mapOf(DownloadPick.All to 2), actions = listOf(DownloadAction.DeleteAll))
    app {
      press("Download chapters")
      onNodeWithText("Next chapter").assertIsNotEnabled()
      tap("All")
      press("Download chapters")
      tap("Delete all downloads")
      assertEquals(listOf("download 1 All", "DeleteAll"), downloads.asked)
    }
  }

  @Test
  fun aSourceSaysHowManyAreDownloaded() = app {
    downloads.state.value = DownloadsState(stored = mapOf("A" to 12))
    tap("Choose a source")
    onNodeWithContentDescription("Source A, EN, 3 new, chapter 3, 2 hours ago, 12 downloaded").assertIsDisplayed()
  }
}
