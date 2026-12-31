package com.anipoex.ui.settings

import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.runComposeUiTest
import com.anipoex.shared.session.SessionState
import com.anipoex.shared.session.Viewer
import com.anipoex.shared.settings.SettingsPage
import kotlin.test.Test
import kotlin.test.assertEquals

@OptIn(ExperimentalTestApi::class)
class SettingsIndexTest {
  private val opened = mutableListOf<SettingsPage>()

  private fun index(session: SessionState, badge: Int = 0, check: ComposeUiTest.() -> Unit) = runComposeUiTest {
    val values = mapOf(SettingsPage.Activity to "", SettingsPage.Sync to "GitHub")
    setContent { SettingsIndexPage(session, values, badge, rememberLazyListState(), opened::add) }
    check()
  }

  @Test
  fun eachRowSaysWhatItIsSetToAndOpensItsPage() = index(SessionState.SignedIn(Viewer(1, "reader", null)), badge = 2) {
    onNodeWithText("GitHub").assertExists()
    onNodeWithText("Scans, downloads and changes waiting to be sent").assertExists()
    onNodeWithContentDescription("2 changes not sent", useUnmergedTree = true).assertExists()
    listOf("reader", "Activity", "Downloads").forEach { onNodeWithText(it).performClick() }
    assertEquals(listOf(SettingsPage.Account, SettingsPage.Activity, SettingsPage.Downloads), opened)
  }

  @Test
  fun signedOutItSaysWhy() = index(SessionState.SignedOut("Your session ended")) {
    onNodeWithText("Your session ended").assertExists()
    onNodeWithText("Stats").assertDoesNotExist()
    onNodeWithText("AniList").performClick()
    assertEquals(listOf(SettingsPage.Account), opened)
  }
}
