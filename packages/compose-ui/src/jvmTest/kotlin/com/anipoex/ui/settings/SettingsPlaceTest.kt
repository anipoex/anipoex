package com.anipoex.ui.settings

import androidx.compose.runtime.saveable.SaverScope
import com.anipoex.shared.settings.SettingsPage
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class SettingsPlaceTest {
  private val deep = SettingsPlace(listOf(SettingsPage.Downloads, SettingsPage.Activity), manga = 7)

  @Test
  fun backGoesTheWayItCame() {
    val steps = generateSequence(deep) { it.back() }.take(4).toList()
    assertEquals(deep.copy(manga = null), steps[1])
    assertEquals(listOf(SettingsPage.Downloads), steps[2].pages)
    assertTrue(steps[3].isIndex)
  }

  @Test
  fun itComesBackAsItWas() =
    listOf(deep, SettingsPlace(), SettingsPlace(listOf(SettingsPage.Sync))).forEach {
      assertEquals(it, SettingsPlaceSaver.run { restore(SaverScope { true }.save(it)!!) })
    }
}
