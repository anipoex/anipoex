package com.anipoex.ui.community

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.platform.WindowInfo
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.click
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.navigationevent.DirectNavigationEventInput
import androidx.navigationevent.NavigationEventDispatcher
import androidx.navigationevent.NavigationEventDispatcherOwner
import androidx.navigationevent.compose.LocalNavigationEventDispatcherOwner
import com.anipoex.shared.community.ForumThread
import com.anipoex.shared.community.ThreadRow
import com.anipoex.ui.Problems
import com.anipoex.ui.detail.OneManga
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlinx.coroutines.CompletableDeferred

@OptIn(ExperimentalTestApi::class)
class ThreadSheetTest {
  private val thread = FakeOpenThread()
  private val system = DirectNavigationEventInput()
  private val back =
    object : NavigationEventDispatcherOwner {
      override val navigationEventDispatcher = NavigationEventDispatcher().apply { addInput(system) }
    }
  private var width by mutableStateOf(412)

  private fun sheet(vararg rows: ThreadRow, check: ComposeUiTest.() -> Unit) = runComposeUiTest {
    thread.shows(*rows)
    setContent { Window { ThreadSheet(thread) } }
    waitForIdle()
    check()
  }

  @Composable
  private fun Window(content: @Composable () -> Unit) {
    val real = LocalWindowInfo.current
    val window =
      object : WindowInfo by real {
        override val containerDpSize = DpSize(width.dp, 700.dp)
      }
    CompositionLocalProvider(LocalWindowInfo provides window, LocalNavigationEventDispatcherOwner provides back, content = content)
  }

  private fun ComposeUiTest.tap(text: String) {
    onNodeWithText(text).performClick()
    waitForIdle()
  }

  private fun ComposeUiTest.press(name: String) {
    onNodeWithContentDescription(name).performClick()
    waitForIdle()
  }

  private fun ComposeUiTest.type(text: String) {
    onNode(hasSetTextAction()).performTextInput(text)
    waitForIdle()
  }

  @Test
  fun aCommentIsReadAsOneSentence() {
    val row = row(comment(2, "user-2", "Good **chapter**", likes = 3), parent = "user-1")
    sheet(row) {
      onNodeWithContentDescription(row.spoken).assertIsDisplayed()
      onNodeWithText("Good chapter").assertDoesNotExist()
    }
  }

  @Test
  fun aSpoilerStaysHiddenUntilAsked() {
    val spoiler = comment(2, "user-2", "~!They win!~")
    sheet(row(spoiler)) {
      onNodeWithContentDescription("They win", substring = true).assertDoesNotExist()
      tap("Show spoiler")
      assertTrue("spoilers 2" in thread.said)
      thread.shows(row(spoiler, revealed = true))
      waitForIdle()
      onNodeWithContentDescription("They win", substring = true).assertIsDisplayed()
      onNodeWithText("Hide spoiler").assertIsDisplayed()
    }
  }

  @Test
  fun theMenuOffersOnlyWhatIsMine() {
    val theirs = row(comment(2, "user-2", "Theirs"))
    val mine = row(comment(3, "user-3", "Mine"), mine = true)
    sheet(theirs, mine) {
      press(theirs.spoken)
      onNodeWithText("Copy text").assertIsDisplayed()
      onNodeWithText("Edit").assertDoesNotExist()
      tap("Copy text")
      press(mine.spoken)
      tap("Edit")
      onNodeWithText("Editing your comment").assertIsDisplayed()
      onNode(hasSetTextAction() and hasText("Mine")).assertIsFocused()
    }
  }

  @Test
  fun deletingAsksFirst() {
    val mine = row(comment(3, "user-3", "Mine"), mine = true)
    sheet(mine) {
      press(mine.spoken)
      tap("Delete")
      onNodeWithText("Delete this comment?").assertIsDisplayed()
      assertFalse("remove 3" in thread.said)
      tap("Delete")
      assertTrue("remove 3" in thread.said)
    }
  }

  @Test fun aBottomSheetWithADraftAsksBeforeClosing() = asksBeforeClosing(412)

  @Test fun aDialogWithADraftAsksBeforeClosing() = asksBeforeClosing(1_000)

  private fun asksBeforeClosing(window: Int) {
    width = window
    sheet {
      type("Half a thought")
      val ways =
        listOf<ComposeUiTest.() -> Unit>(
          { press("Close") },
          { onAllNodes(isRoot()).onFirst().performTouchInput { click(topLeft) } },
          // Escape on a desktop comes the same way.
          { runOnUiThread { system.backCompleted() } },
        )
      ways.forEachIndexed { index, close ->
        close()
        waitForIdle()
        assertFalse("close" in thread.said, "way $index closed it")
        val asked = onAllNodes(hasText("Discard this comment?")).fetchSemanticsNodes().size
        assertEquals(1, asked, "way $index")
        tap("Keep editing")
        onNode(hasSetTextAction() and hasText("Half a thought")).assertIsDisplayed()
      }
      press("Close")
      tap("Discard")
      assertTrue("close" in thread.said)
    }
  }

  @Test
  fun withoutADraftItJustCloses() = sheet {
    press("Close")
    assertTrue("close" in thread.said)
    assertEquals("front false", thread.said.last())
  }

  @Test
  fun theDraftSurvivesARotation() = sheet {
    type("Half a thought")
    width = 1_000
    waitForIdle()
    onNode(hasSetTextAction() and hasText("Half a thought")).assertIsDisplayed()
  }

  @Test
  fun aReplyTakesTheFieldAndCanBeCancelled() {
    val theirs = row(comment(2, "user-2", "Theirs"))
    sheet(theirs) {
      onNodeWithContentDescription("Send").assertIsNotEnabled()
      onNodeWithContentDescription("Reply to user-2", useUnmergedTree = true).performClick()
      waitForIdle()
      onNodeWithText("Replying to user-2").assertIsDisplayed()
      onNode(hasSetTextAction()).assertIsFocused()
      type("Yes")
      press("Send")
      assertTrue("send" in thread.said)
      press("Cancel reply")
      onNodeWithText("Replying to user-2").assertDoesNotExist()
    }
  }

  @Test
  fun aSpoilerIsTypedBetweenItsMarks() = sheet {
    type("So ")
    press("Add a spoiler")
    type("he wins")
    onNode(hasSetTextAction() and hasText("So ~!he wins!~")).assertIsDisplayed()
  }

  @Test
  fun aLockedThreadHasNoField() = sheet {
    thread.state.value = thread.state.value.let { it.copy(thread = it.thread!!.copy(locked = true)) }
    waitForIdle()
    onNode(hasSetTextAction()).assertDoesNotExist()
    onNodeWithText("This thread is locked. You can read it but not reply.").assertIsDisplayed()
  }

  @Test
  fun aFoldSaysIfItIsOpen() = sheet(ThreadRow.Fold(5, 3, open = false, indent = 1, lines = emptyList())) {
    val fold = onNodeWithText("View 3 more replies")
    assertEquals("Collapsed", fold.fetchSemanticsNode().config.getOrNull(SemanticsProperties.StateDescription))
    fold.performClick()
    assertTrue("fold 5" in thread.said)
  }

  @Test
  fun aDeletedThreadClosesWithoutAsking() = runComposeUiTest {
    thread.shows()
    setContent {
      ThreadSheet(thread)
      Problems(OneManga(null), thread)
    }
    type("Half a thought")
    thread.state.value = thread.state.value.copy(gone = "This thread no longer exists")
    waitForIdle()
    assertTrue("close" in thread.said)
    onNode(hasSetTextAction()).assertDoesNotExist()
    onNodeWithText("This thread no longer exists").assertIsDisplayed()
  }

  @Test
  fun postStaysOffUntilItCanBeSent() = runComposeUiTest {
    val threads = FakeThreads()
    val posted = mutableListOf<ForumThread>()
    setContent { Window { NewThreadSheet(threads, {}) { posted += it } } }
    fun field(label: String) = onNode(hasSetTextAction() and hasText(label))
    onNodeWithText("The title needs at least 6 characters.").assertDoesNotExist()
    field("Title").performTextInput("A long title")
    onNodeWithText("The post needs at least 10 characters.").assertIsDisplayed()
    onNode(hasText("Post") and !hasSetTextAction()).assertIsNotEnabled()
    field("Post").performTextInput("A post that is long")
    onNode(hasText("Post") and !hasSetTextAction()).assertIsEnabled().performClick()
    waitForIdle()
    onNodeWithText("Posting…").assertIsNotEnabled()

    threads.answer.complete(null)
    waitForIdle()
    onNodeWithText("Couldn't post the thread. Try again.").assertIsDisplayed()
    threads.answer = CompletableDeferred(thread(9))
    onNode(hasText("Post") and !hasSetTextAction()).performClick()
    waitForIdle()
    assertEquals(listOf(9), posted.map { it.id })
  }
}
