package com.anipoex.ui.settings

import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.UriHandler
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.runComposeUiTest
import com.anipoex.shared.settings.Palette
import com.anipoex.shared.settings.RefreshOptions
import com.anipoex.shared.settings.Theme
import com.anipoex.shared.settings.ThemeMode
import com.anipoex.ui.shell.colors
import kotlin.math.max
import kotlin.math.min
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

@OptIn(ExperimentalTestApi::class)
class AppearanceTest {
  private var theme by mutableStateOf(Theme())
  private val asked = mutableListOf<Any>()

  private fun page(check: ComposeUiTest.() -> Unit) = runComposeUiTest {
    setContent {
      LazyColumn { appearance(theme, { theme = theme.copy(mode = it) }) { theme = theme.copy(palette = it) } }
    }
    check()
  }

  @Test
  fun aPaletteAndAModeArePicked() = page {
    onNodeWithText("Default").assertIsSelected()
    onNodeWithText("Grass").performScrollTo().performClick()
    onNodeWithText("Grass").assertIsSelected()
    onNodeWithText("Theme").performClick()
    onNodeWithText("Dark").performClick()
    waitForIdle()
    assertEquals(Theme(ThemeMode.Dark, Palette.Grass), theme)
  }

  /** One color out of place in the tables would leave text that can't be read. */
  @Test
  fun everyPaletteCanBeRead() {
    fun contrast(a: Color, b: Color) =
      (max(a.luminance(), b.luminance()) + 0.05f) / (min(a.luminance(), b.luminance()) + 0.05f)
    for (palette in Palette.entries) for (dark in listOf(false, true)) {
      val it = palette.colors(dark)
      assertEquals(dark, it.surface.luminance() < 0.5f)
      listOf(
          it.onPrimary to it.primary,
          it.onPrimaryContainer to it.primaryContainer,
          it.onSecondaryContainer to it.secondaryContainer,
          it.onTertiaryContainer to it.tertiaryContainer,
          it.onError to it.error,
          it.onSurface to it.surface,
          it.onSurfaceVariant to it.surfaceContainerHighest,
          it.inverseOnSurface to it.inverseSurface,
          it.primary to it.surface,
          it.onTertiaryFixedVariant to it.tertiaryFixed,
        )
        .forEach { (text, back) -> assertTrue(contrast(text, back) >= 4.5f, "$palette dark=$dark $text on $back") }
    }
  }

  @Test
  fun theMinutesAreAskedOnlyWhenOpeningRefreshes() = runComposeUiTest {
    var options by mutableStateOf(RefreshOptions())
    setContent { LazyColumn { refreshSettings(options, { options = options.copy(onOpen = it) }, asked::add) } }
    onNodeWithText("Refresh after").performClick()
    onNodeWithText("1 hour").performClick()
    onNodeWithText("Refresh when opening").assertIsOn().performClick()
    onNodeWithText("Refresh after").assertDoesNotExist()
    assertEquals(listOf<Any>(60), asked)
  }

  @Test
  fun aboutSaysTheVersionAndOpensItsLinks() = runComposeUiTest {
    val links = object : UriHandler {
      override fun openUri(uri: String) {
        asked += uri
      }
    }
    setContent { CompositionLocalProvider(LocalUriHandler provides links) { LazyColumn { about("1.2.3") } } }
    onNodeWithText("1.2.3", useUnmergedTree = true).assertExists()
    onNodeWithText("Release notes").performClick()
    onNodeWithText("Source code").performClick()
    assertEquals(
      listOf<Any>("https://github.com/anipoex/anipoex/releases", "https://github.com/anipoex/anipoex"),
      asked,
    )
  }
}
