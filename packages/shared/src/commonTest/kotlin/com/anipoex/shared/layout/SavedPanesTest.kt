package com.anipoex.shared.layout

import com.anipoex.shared.Memory
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class SavedPanesTest {
  @Test
  fun theDividerComesBackWithoutTheManga() {
    val saved = Memory()
    assertNull(SavedPanes(saved).read())

    SavedPanes(saved).write(Panes(963, manga = 3, library = 420))
    assertEquals(Panes(0, library = 420), SavedPanes(saved).read())

    SavedPanes(saved).write(Panes(963).preset(PanePreset.Grid))
    assertEquals(Panes(0, shown = Shown.Library), SavedPanes(saved).read())

    SavedPanes(saved).write(Panes(963, manga = 3, shown = Shown.Detail))
    assertEquals(Panes(0), SavedPanes(saved).read())
  }

  @Test
  fun whatItCannotReadIsNoChoice() {
    assertNull(SavedPanes(Memory("device.panes" to "Sideways 3")).read())
    assertNull(SavedPanes(Memory("device.panes" to "")).read())
  }
}
