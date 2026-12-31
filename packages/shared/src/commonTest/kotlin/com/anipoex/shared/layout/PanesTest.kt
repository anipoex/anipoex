package com.anipoex.shared.layout

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue

class PanesTest {
  private val open = Panes(963, manga = 7)

  @Test fun aPhoneOnItsSideStaysAPhone() = assertTrue(isCompact(900, 400))

  @Test fun aTabletIsNotCompact() = assertFalse(isCompact(744, 1133))

  @Test fun presetsPlaceTheDivider() {
    assertEquals(listOf(963, 633, 360, 0), PanePreset.entries.map { open.preset(it).x })
    assertEquals(PanePreset.entries, PanePreset.entries.map { open.preset(it).preset })
    assertNull(open.moved(500).preset)
  }

  @Test fun snapsToTheFourPositions() {
    assertEquals(0, open.moved(189).x)
    assertEquals(280, open.moved(190).x)
    assertEquals(500, open.moved(500).x)
    assertEquals(673, open.moved(700).x)
    assertEquals(963, open.moved(820).x)
  }

  @Test fun arrowsStepAndNeverGetStuck() {
    assertEquals(540, open.moved(500).stepped(40).x)
    assertEquals(0, open.moved(280).stepped(-40).x)
    assertEquals(280, open.moved(0).stepped(40).x)
    assertEquals(963, open.moved(673).stepped(40).x)
    assertEquals(673, open.moved(963).stepped(-40).x)
  }

  @Test fun aDoubleTapGoesToTheNearestDivision() {
    assertEquals(360, open.moved(400).nearest().x)
    assertEquals(633, open.moved(560).nearest().x)
    assertEquals(360, open.moved(0).nearest().x)
    assertEquals(633, open.moved(963).nearest().x)
  }

  @Test fun aSmallerWindowKeepsTheDetailOpen() = assertEquals(410, open.moved(633).resized(700).x)

  @Test fun wideningAgainRestoresTheWidth() =
    assertEquals(633, open.moved(633).resized(700).resized(963).x)

  @Test fun gridOnlyStaysGridOnly() = assertEquals(700, open.preset(PanePreset.Grid).resized(700).x)

  @Test fun aFullDetailStaysFull() = assertEquals(0, open.moved(0).resized(1200).x)

  @Test fun openingAMangaMakesRoomForIt() {
    assertEquals(633, Panes(963, shown = Shown.Library).opened(7).x)
    assertEquals(500, open.moved(500).opened(8).x)
  }

  @Test fun aPhoneShowsOnePaneAtATime() {
    val phone = Panes(390, compact = true)
    assertEquals(390, phone.x)
    assertEquals(0, phone.opened(7).x)
    assertEquals(390, phone.opened(7).back().x)
    assertNull(phone.opened(7).back().manga)
  }

  @Test fun theMangaSurvivesGoingCompactAndBack() {
    val phone = open.moved(500).resized(390, compact = true)
    assertEquals(0, phone.x)
    assertEquals(500, phone.resized(963).x)
    assertEquals(7, phone.resized(963).manga)
  }

  @Test fun withoutRoomForBothOnlyOneShows() {
    assertEquals(0, open.resized(520).x)
    assertEquals(520, Panes(520).x)
  }

  @Test fun backFromAFullDetailRestoresTheWidth() {
    assertEquals(500, open.moved(500).moved(0).back().x)
    assertEquals(7, open.moved(0).back().manga)
  }

  @Test fun theLibraryStaysWithoutAManga() = assertEquals(280, Panes(963).moved(100).x)

  @Test fun eachPaneAdaptsToItsOwnWidth() {
    assertTrue(open.moved(399).libraryIsNarrow)
    assertFalse(open.moved(400).libraryIsNarrow)
    assertTrue(open.moved(403).detailIsWide)
    assertFalse(open.moved(404).detailIsWide)
  }

  @Test
  fun onlyAnOpenMangaCoversTheLibrary() {
    val wide = Panes(1200).opened(1)
    assertEquals(listOf(false, true), listOf(wide, wide.preset(PanePreset.Detail)).map { it.covered })
    assertEquals(listOf(false, true), listOf(Panes(400), Panes(400).opened(1)).map { it.covered })
    assertEquals(false, Panes(0).covered, "not measured yet")
  }

  @Test
  fun closingTheMangaBringsTheLibraryBack() {
    listOf(Panes(400).opened(1), Panes(1200).opened(1).preset(PanePreset.Detail)).forEach {
      assertEquals(listOf(null, false), it.closed().run { listOf(manga, covered) }, "at ${it.width}")
    }
    assertEquals(Shown.Library, Panes(1200, manga = 1, shown = Shown.Library).closed().shown)
  }
}
