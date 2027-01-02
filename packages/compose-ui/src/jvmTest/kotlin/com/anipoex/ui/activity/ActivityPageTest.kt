package com.anipoex.ui.activity

import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.runComposeUiTest
import com.anipoex.shared.activity.ActivityAction
import com.anipoex.shared.activity.ActivityEmpty
import com.anipoex.shared.activity.ActivityFilter
import com.anipoex.shared.activity.ActivityGroup
import com.anipoex.shared.activity.ActivityRow
import com.anipoex.shared.activity.ActivitySection
import com.anipoex.shared.activity.ActivityState
import com.anipoex.shared.activity.ActivityStatus
import com.anipoex.shared.activity.ActivityFigure
import com.anipoex.shared.activity.StatusKind
import com.anipoex.shared.community.Confirm
import com.anipoex.shared.sources.SourceStep
import com.anipoex.ui.trackers.FakeTracker
import kotlin.test.Test
import kotlin.test.assertEquals

@OptIn(ExperimentalTestApi::class)
class ActivityPageTest {
  private val activity = FakeActivity()
  private val tracker = FakeTracker()
  private val opened = mutableListOf<Any>()

  private val running =
    ActivityRow(
      "scan/1", "Manga 1", "1/3 sources", manga = 1, progress = 0.3, open = false,
      marks = listOf(SourceStep.Found, SourceStep.Waiting), actions = listOf(ActivityAction.StopManga),
    )
  private val next =
    ActivityRow(
      "next/4", "Manga 2", manga = 2, place = 1,
      actions = listOf(ActivityAction.ScanNext, ActivityAction.Remove),
    )

  private fun page(state: ActivityState, check: ComposeUiTest.() -> Unit) = runComposeUiTest {
    activity.state.value = state
    setContent {
      ActivityPage(
        activity, tracker, { opened += "scan" }, { opened += it }, { opened += "choose $it" }, { opened += "sync" },
      ) {
        opened += "back"
      }
    }
    waitForIdle()
    check()
  }

  private fun groups(vararg groups: ActivityGroup) = ActivityState(groups = groups.toList())

  private fun ComposeUiTest.tap(text: String) {
    onNodeWithText(text).performClick()
    waitForIdle()
  }

  private fun ComposeUiTest.actions(of: String) {
    onNodeWithContentDescription("Actions for $of").performClick()
    waitForIdle()
  }

  @Test
  fun aRunningMangaOpensOnATapAndHasItsMenu() =
    page(groups(ActivityGroup(ActivitySection.Running, "Running · 1", listOf(running)))) {
      tap("Manga 1")
      actions("Manga 1")
      tap("Open manga")
      actions("Manga 1")
      tap("Show sources")
      actions("Manga 1")
      tap("Stop this manga")
      assertEquals(listOf("toggle scan/1", "toggle scan/1", "StopManga scan/1"), activity.asked)
      assertEquals(listOf<Any>(1), opened)
    }

  @Test
  fun whatWaitsOpensItsManga() =
    page(groups(ActivityGroup(ActivitySection.Next, "Up next · 1", listOf(next), listOf(ActivityAction.Clear)))) {
      onNodeWithText("Each starts when the one before has 2 sources left").assertExists()
      tap("Manga 2")
      actions("Manga 2")
      tap("Scan next")
      tap("Clear")
      assertEquals(listOf<Any>(2), opened)
      assertEquals(listOf("ScanNext next/4", "Clear"), activity.asked)
    }

  @Test
  fun aSyncOpensItsPageAndASlowSourceNothing() =
    page(
      groups(
        ActivityGroup(ActivitySection.Skipped, "Skipped", listOf(ActivityRow("skipped/a", "Source A", "In 2 manga"))),
        ActivityGroup(ActivitySection.Sync, "Sync", listOf(ActivityRow("sync/gist", "GitHub gist", "Syncing…"))),
      )
    ) {
      tap("Source A")
      tap("GitHub gist")
      assertEquals(listOf<Any>("sync"), opened)
    }

  @Test
  fun aSourceThatEndedHasNoMenu() {
    val rows =
      listOf(
        running.copy(open = true),
        ActivityRow("scan/1/a", "Source A", "+2", child = true, marks = listOf(SourceStep.Found)),
        ActivityRow(
          "scan/1/b", "Source B", "Scanning", child = true, marks = listOf(SourceStep.Scanning),
          actions = listOf(ActivityAction.StopSource),
        ),
      )
    page(groups(ActivityGroup(ActivitySection.Running, "Running · 1", rows))) {
      onNodeWithText("+2").assertExists()
      onNodeWithContentDescription("Actions for Source A").assertDoesNotExist()
      actions("Source B")
      tap("Stop this source")
      assertEquals(listOf("StopSource scan/1/b"), activity.asked)
    }
  }

  @Test
  fun theFiltersSayHowManyTheyHave() =
    page(
      ActivityState(
        counts = mapOf(ActivityFilter.All to 3, ActivityFilter.Scans to 3, ActivityFilter.Sync to 0),
        empty = ActivityEmpty.Filter,
      )
    ) {
      onNodeWithText("Nothing here").assertExists()
      onNodeWithText("Sync").assertExists()
      tap("Scans · 3")
      assertEquals(listOf("filter Scans"), activity.asked)
    }

  @Test
  fun theCardSaysHowTheReadingScanGoes() {
    val card =
      ActivityStatus(
        StatusKind.Reading, "Reading scan", "4 of 7 manga", progress = 0.5,
        figures = listOf(ActivityFigure("With new chapters", 1), ActivityFigure("Left", 3)),
      )
    page(ActivityState(status = card, scanning = true)) {
      listOf("Reading scan", "4 of 7 manga", "With new chapters", "Left").forEach { onNodeWithText(it).assertExists() }
      onNodeWithContentDescription("Stop all scans").performClick()
      assertEquals(listOf("StopAll"), activity.asked)
    }
  }

  @Test
  fun aPausedQueueResumesFromTheCard() {
    val card = ActivityStatus(StatusKind.Paused, "Downloads paused", "Paused by you", ActivityAction.ResumeAll)
    page(ActivityState(status = card)) {
      tap("Resume")
      assertEquals(listOf("ResumeAll"), activity.asked)
    }
  }

  @Test
  fun withNothingToShowItOffersAScan() = page(ActivityState(empty = ActivityEmpty.All)) {
    onNodeWithText("All caught up").assertExists()
    onNodeWithText("Scans").assertDoesNotExist()
    tap("Scan Reading")
    onNodeWithContentDescription("Back").performClick()
    assertEquals(listOf<Any>("scan", "back"), opened)
  }

  @Test
  fun givingUpAChangeAsks() = page(ActivityState()) {
    activity.asking.value = Confirm("Discard this progress?", null, confirm = "Discard", cancel = "Keep it")
    waitForIdle()
    tap("Discard")
    assertEquals(listOf("answer true"), activity.asked)
  }

  @Test
  fun aChangeForTheOtherSiteLeadsToWhatSendsIt() {
    fun row(manga: Int, action: ActivityAction) =
      ActivityRow("send/mangaupdates/$manga", "Manga $manga", "Line", manga, problem = true, actions = listOf(action))
    val rows = listOf(row(3, ActivityAction.Choose), row(4, ActivityAction.SignIn), row(5, ActivityAction.Send))
    page(groups(ActivityGroup(ActivitySection.Unsent, "Not sent", rows))) {
      actions("Manga 3")
      tap("Choose")
      assertEquals(listOf<Any>("choose 3"), opened)
      actions("Manga 5")
      tap("Retry")
      assertEquals(listOf("Send send/mangaupdates/5"), activity.asked)
      actions("Manga 4")
      tap("Sign in")
      onNodeWithText("Sign in to MangaUpdates").assertExists()
    }
  }
}
