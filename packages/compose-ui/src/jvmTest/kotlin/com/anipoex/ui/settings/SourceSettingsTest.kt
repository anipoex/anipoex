package com.anipoex.ui.settings

import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.runComposeUiTest
import com.anipoex.shared.extensions.Dns
import com.anipoex.shared.extensions.Language
import com.anipoex.shared.notices.NoticeOptions
import com.anipoex.shared.sources.SourceOptions
import kotlin.test.Test
import kotlin.test.assertEquals

@OptIn(ExperimentalTestApi::class)
class SourceSettingsTest {
  private val asked = mutableListOf<Any>()

  private fun page(vararg languages: Language, check: ComposeUiTest.() -> Unit) = runComposeUiTest {
    setContent {
      LazyColumn {
        val options = SourceOptions(true, languages.toList())
        sourceSettings(options, Dns.System, asked::add, asked::add, asked::add) { code, to ->
          asked += code to to
        }
      }
    }
    check()
  }

  @Test
  fun theSwitchTurnsOffTheAutomaticChoice() = page {
    onNodeWithText("Auto-pick a source").assertIsOn().performClick()
    onNodeWithText("Install an extension in one language to order them here.").assertExists()
    assertEquals(listOf<Any>(false), asked)
  }

  @Test
  fun blockedNoticesLeadToTheSystemsSettings() = runComposeUiTest {
    var options by mutableStateOf(NoticeOptions(on = true))
    setContent { LazyColumn { noticeSettings(options, asked::add) { asked += "settings" } } }
    onNodeWithText("Open settings").assertDoesNotExist()
    options = options.copy(blocked = true)
    onNodeWithText("Notifications are off in system settings").assertExists()
    onNodeWithText("Open settings").performClick()
    onNodeWithText("New chapter notifications").assertIsOn().performClick()
    options = options.copy(on = false)
    onNodeWithText("Open settings").assertDoesNotExist()
    assertEquals(listOf<Any>("settings", false), asked)
  }

  @Test
  fun aLanguageMovesFromItsMenu() = page(Language("en", "English"), Language("es", "Spanish"), Language("fr", "French")) {
    onNodeWithContentDescription("Move French").performClick()
    onNodeWithText("Move down").assertIsNotEnabled()
    onNodeWithText("Move up").performClick()
    onNodeWithContentDescription("Move French").performClick()
    onNodeWithText("Move to top").performClick()
    waitForIdle()
    assertEquals(listOf<Any>("fr" to 1, "fr" to 0), asked)
  }

  @Test
  fun theDnsIsPickedFromItsMenu() = page {
    onNodeWithText("DNS").performClick()
    onNodeWithText("Quad9").performClick()
    waitForIdle()
    assertEquals(listOf<Any>(Dns.Quad9), asked)
  }

  @Test
  fun slowSourcesCanBeSkippedSooner() = page {
    onNodeWithText("Skip slow sources").performClick()
    onNodeWithText("30 s").performClick()
    waitForIdle()
    assertEquals(listOf<Any>(30), asked)
  }
}
