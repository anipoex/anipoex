package com.anipoex.ui.shell

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.unit.dp
import com.anipoex.shared.layout.SavedPanes
import com.anipoex.ui.library.NoMemory
import kotlin.test.Test
import kotlin.test.assertEquals

@OptIn(ExperimentalTestApi::class)
class AdaptiveShellTest {
  @Test fun onlyTheOpenTabTellsItWasPressedAgain() = listOf(412, 1_000).forEach(::pressTabs)

  /** A bar on the narrow one, a rail on the wide one. */
  private fun pressTabs(width: Int) = runComposeUiTest {
    var again = 0
    setContent {
      Box(Modifier.requiredSize(width.dp, 700.dp)) {
        AdaptiveShell(SavedPanes(NoMemory()), 0, { again++ }, { _, _ -> }, { _, _, _ -> }, {}, {})
      }
    }
    val counts =
      listOf("Manga", "Extensions", "Extensions", "Manga").map {
        onNodeWithText(it).performClick()
        waitForIdle()
        again
      }
    assertEquals(listOf(1, 1, 2, 2), counts, "at $width")
  }
}
