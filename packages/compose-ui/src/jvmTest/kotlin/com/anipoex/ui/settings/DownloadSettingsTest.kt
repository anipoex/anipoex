package com.anipoex.ui.settings

import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.runComposeUiTest
import com.anipoex.shared.community.Confirm
import com.anipoex.shared.downloads.DownloadAction
import com.anipoex.shared.downloads.DownloadPlace
import com.anipoex.shared.downloads.QueueLine
import com.anipoex.shared.downloads.SaveTo
import com.anipoex.ui.downloads.Asking
import com.anipoex.ui.downloads.FakeDownloads
import kotlin.test.Test
import kotlin.test.assertEquals

@OptIn(ExperimentalTestApi::class)
class DownloadSettingsTest {
  private val downloads = FakeDownloads()

  private fun page(check: ComposeUiTest.() -> Unit) = runComposeUiTest {
    setContent {
      val place by downloads.place.collectAsState()
      val queue by downloads.queue.collectAsState()
      LazyColumn {
        downloadSettings(place, queue, downloads, { downloads.asked += "activity" }) { downloads.asked += "pick" }
      }
      Asking(downloads)
    }
    waitForIdle()
    check()
  }

  private fun ComposeUiTest.tap(text: String) {
    onNodeWithText(text).performClick()
    waitForIdle()
  }

  @Test
  fun aFolderIsPickedTheFirstTime() = page {
    onNodeWithText("No sync folder: they stay on this device").assertExists()
    tap("Save to")
    tap("Folder")
    tap("Save to")
    tap("This device")
    assertEquals(listOf("pick", "save to Device"), downloads.asked)
    downloads.place.value = DownloadPlace(SaveTo.Folder, "Comics")
    waitForIdle()
    tap("Change")
    assertEquals("pick", downloads.asked.last())
  }

  @Test
  fun theQueueIsRunFromHere() = page {
    onNodeWithText("Queue").assertDoesNotExist()
    val actions = listOf(DownloadAction.PauseAll, DownloadAction.CancelAll)
    downloads.queue.value = QueueLine("Downloading · 3 chapters left", actions)
    waitForIdle()
    onNodeWithText("Downloading · 3 chapters left").assertExists()
    tap("Queue")
    tap("Pause downloads")
    tap("Queue")
    tap("Show activity")
    assertEquals(listOf("PauseAll", "activity"), downloads.asked)
  }

  @Test
  fun whatIsAskedIsAnswered() = page {
    downloads.asking.value = Confirm("Move 2 chapters?", null, confirm = "Move", cancel = "Leave them")
    waitForIdle()
    tap("Move")
    onNodeWithText("Move 2 chapters?").assertDoesNotExist()
    downloads.asking.value = Confirm("Delete?", null, confirm = "Delete", cancel = "Cancel")
    waitForIdle()
    tap("Cancel")
    assertEquals(listOf("answer true", "answer false"), downloads.asked)
  }
}
