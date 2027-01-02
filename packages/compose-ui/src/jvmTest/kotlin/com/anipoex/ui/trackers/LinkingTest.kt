package com.anipoex.ui.trackers

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.UriHandler
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.unit.dp
import com.anipoex.shared.community.Paged
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.TrackingForm
import com.anipoex.shared.trackers.LinkChoice
import com.anipoex.shared.trackers.LinkOption
import com.anipoex.shared.trackers.LinkQuestion
import com.anipoex.shared.trackers.LinkSearch
import com.anipoex.shared.trackers.Linked
import com.anipoex.shared.trackers.Series
import com.anipoex.shared.trackers.TrackerAction
import com.anipoex.shared.trackers.TrackerKind
import com.anipoex.shared.trackers.TrackerLogos
import com.anipoex.shared.trackers.TrackerRow
import com.anipoex.ui.detail.OneManga
import com.anipoex.ui.detail.OnePage
import com.anipoex.ui.detail.Tracking
import com.anipoex.ui.detail.TrackingSheet
import com.anipoex.ui.settings.SiteAccount
import kotlin.test.Test
import kotlin.test.assertEquals

@OptIn(ExperimentalTestApi::class)
class LinkingTest {
  private val unlinked =
    TrackerRow(TrackerKind.Unlinked, "Not linked", "Not linked", TrackerAction.Change, emptyList(), null)
  private val linked =
    TrackerRow(
      TrackerKind.Linked, "Linked", "Linked", null,
      listOf(TrackerAction.SendNow, TrackerAction.Open, TrackerAction.Change, TrackerAction.Unlink),
      "https://example.org/9",
    )
  private val links = mutableListOf<String>()

  private fun sheet(row: TrackerRow, check: ComposeUiTest.(FakeTracker) -> Unit) = runComposeUiTest {
    val tracker = FakeTracker(FakeSite(row = row))
    val library = OneManga(TrackingForm(ListStatus.Reading, 12))
    val details = OnePage()
    val handler =
      object : UriHandler {
        override fun openUri(uri: String) {
          links += uri
        }
      }
    setContent {
      CompositionLocalProvider(LocalUriHandler provides handler) {
        Box(Modifier.requiredSize(412.dp, 700.dp)) {
          TrackingSheet(library, details, tracker, details.state.value.manga!!) {}
        }
      }
    }
    waitForIdle()
    check(tracker)
  }

  private fun ComposeUiTest.tap(text: String) {
    onNodeWithText(text).performClick()
    waitForIdle()
  }

  @Test
  fun anUnlinkedOneIsFoundAndAskedAbout() = sheet(unlinked) { tracker ->
    tap("MangaUpdates")
    onNodeWithText("Name").performTextReplacement("Other")
    onNodeWithText("Other").performImeAction()
    val found = listOf(Series("9", "First", type = "Manga", year = 2019), Series("8", "Second"))
    tracker.search.value = LinkSearch(1, "8", "Other", Paged(found, ended = true))
    waitForIdle()
    onNodeWithText("Manga · 2019", useUnmergedTree = true).assertIsDisplayed()
    onNodeWithText("linked now", useUnmergedTree = true).assertIsDisplayed()
    tap("First")
    tracker.choice.value = LinkChoice(1, "Reading your MangaUpdates list…")
    waitForIdle()
    onNodeWithText("Reading your MangaUpdates list…").assertIsDisplayed()
    val options = listOf(LinkOption("Keep theirs", mine = false), LinkOption("Keep mine", mine = true))
    tracker.choice.value = LinkChoice(1, question = LinkQuestion("Link to “First”?", "Keep which?", options))
    waitForIdle()
    tap("Keep theirs")
    assertEquals(listOf("search 1 Name", "find Other", "pick 9", "keep false"), tracker.asked)
    tracker.search.value = null
    tracker.linked.tryEmit(Linked(1, "First"))
    waitForIdle()
    onNodeWithContentDescription("Linked to “First”", useUnmergedTree = true).assertExists()
  }

  @Test
  fun leavingTheSearchLeavesTheSheetOpen() = sheet(unlinked) { tracker ->
    tap("MangaUpdates")
    tracker.choice.value = LinkChoice(1, "Couldn't link it", failed = true)
    waitForIdle()
    onNodeWithContentDescription("Close search").performClick()
    waitForIdle()
    onNodeWithText("Custom lists").assertIsDisplayed()
    assertEquals(null, tracker.choice.value)
  }

  @Test
  fun aLinkedOneHasItsMenu() = sheet(linked) { tracker ->
    for (action in listOf("Send now", "Open on MangaUpdates")) {
      tap("MangaUpdates")
      tap(action)
    }
    assertEquals(listOf("send 1"), tracker.asked)
    assertEquals(listOf("https://example.org/9"), links)
    tap("MangaUpdates")
    tap("Unlink")
    tap("Cancel")
    for (answer in listOf("Unlink", "Unlink and remove from MangaUpdates")) {
      tap("MangaUpdates")
      tap("Unlink")
      tap(answer)
    }
    assertEquals(listOf("send 1", "unlink 1 false", "unlink 1 true"), tracker.asked)
  }

  @Test
  fun signedOutThereIsNothingToRemove() = sheet(linked) { tracker ->
    tracker.state.value = tracker.state.value.copy(name = null)
    waitForIdle()
    tap("MangaUpdates")
    tap("Unlink")
    onNodeWithText("Unlink and remove from MangaUpdates").assertDoesNotExist()
    onNodeWithText("Your list there stays as it is.", substring = true).assertExists()
  }

  @Test
  fun anotherMangasLinkSaysNothingHere() = sheet(linked) { tracker ->
    tracker.linked.tryEmit(Linked(2, "Another"))
    waitForIdle()
    onNodeWithContentDescription("Linked", useUnmergedTree = true).assertExists()
    val question = LinkQuestion("Link to “Another”?", "Keep which?", listOf(LinkOption("Link", mine = true)))
    for (choice in listOf(LinkChoice(2, "Couldn't link it", failed = true), LinkChoice(2, question = question))) {
      tracker.choice.value = choice
      waitForIdle()
      onNodeWithContentDescription("Linked", useUnmergedTree = true).assertExists()
      onNodeWithText("Link to “Another”?").assertDoesNotExist()
    }
  }

  @Test
  fun theRowIsNamedAfterTheSite() = sheet(linked) {
    onNodeWithContentDescription("MangaUpdates").assert(hasContentDescription("Linked"))
  }

  @Test
  fun aPassingMinuteIsNotReadOut() = sheet(linked) { tracker ->
    val live = SemanticsMatcher.keyIsDefined(SemanticsProperties.LiveRegion)
    fun line() = onNodeWithContentDescription("Linked", useUnmergedTree = true)
    line().assert(live)
    mainClock.advanceTimeBy(31_000)
    line().assert(!live)
    tracker.state.value = tracker.state.value.copy(expired = true)
    waitForIdle()
    line().assert(live)
  }

  @Test
  fun aLapsedSignInIsMadeAgainInTheSheet() =
    sheet(unlinked.copy(kind = TrackerKind.Expired, text = "Sign in again", tap = TrackerAction.SignIn)) { tracker ->
      tracker.state.value = tracker.state.value.copy(expired = true)
      tap("MangaUpdates")
      onNodeWithText("Reader").assertIsDisplayed()
      onNodeWithText("Sign in").assertIsNotEnabled()
      onNodeWithText("Password").performTextInput("example")
      waitForIdle()
      onNodeWithText("Password").performImeAction()
      assertEquals(listOf("sign in Reader example"), tracker.asked)
      // The keyboard stays for a mistyped one.
      tracker.state.value = tracker.state.value.copy(signingIn = true)
      waitForIdle()
      onNodeWithText("Password").assertIsFocused()
      tracker.state.value = tracker.state.value.copy(signingIn = false)
      tracker.state.value = tracker.state.value.copy(problem = "Wrong username or password")
      waitForIdle()
      onNodeWithText("Wrong username or password", useUnmergedTree = true).assertIsDisplayed()
      onNodeWithText("Sign in").assertIsEnabled()
      tracker.state.value = tracker.state.value.copy(problem = null, expired = false)
      waitForIdle()
      onNodeWithText("Custom lists").assertIsDisplayed()
      assertEquals("stop", tracker.asked.last())
    }

  @Test
  fun theAccountSaysHowItIs() = runComposeUiTest {
    val did = mutableListOf<String>()
    val state = mutableStateOf(FakeSite(name = null))
    setContent { SiteAccount(state.value, { did += "in" }) { did += "out" } }
    onNodeWithContentDescription("Sign in to MangaUpdates").performClick()
    onNodeWithContentDescription("Sign out of MangaUpdates").assertDoesNotExist()
    state.value = FakeSite(expired = true)
    waitForIdle()
    onNodeWithText("Sign in again as Reader to send what waits", useUnmergedTree = true).assertExists()
    onNodeWithContentDescription("Sign out of MangaUpdates").performClick()
    state.value = FakeSite()
    waitForIdle()
    onNodeWithContentDescription("Sign in to MangaUpdates").assertDoesNotExist()
    assertEquals(listOf("in", "out"), did)
  }

  @Test
  fun theCardSaysItAll() = runComposeUiTest {
    val library = OneManga(TrackingForm(ListStatus.Reading, 12))
    val manga = OnePage().state.value.manga!!
    setContent { Tracking(library, FakeTracker(FakeSite()), manga) {} }
    onNodeWithContentDescription("Reading, 12/40, Tracked on AniList").assertHasClickAction()
  }
}
