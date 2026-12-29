package com.anipoex.shared.library

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class SelectionTest {
  private val shown = listOf(1, 2, 3, 4, 5)

  private fun picking(vararg manga: Int) = Selection(true, manga.toSet())

  @Test
  fun itStartsWithTheMangaItWasAskedOn() {
    assertEquals(setOf(3), Selection().started(3).picked)
    val empty = Selection().started(null)
    assertTrue(empty.active && empty.picked.isEmpty())
  }

  @Test
  fun aTapPicksAndUnpicks() {
    val one = Selection().started(null).toggled(2)
    assertEquals(setOf(2), one.picked)
    val none = one.toggled(2)
    assertTrue(none.active && none.picked.isEmpty(), "taking the last one off is no way out")
  }

  @Test
  fun aFilterKeepsWhatItHides() {
    assertEquals(setOf(9, 1, 2, 3, 4, 5), picking(9).all(shown).picked)
    assertEquals(picking(9, 1), picking(9, 1).kept(setOf(1, 9, 20)))
  }

  @Test
  fun invertingLeavesHiddenPicksAlone() {
    assertEquals(setOf(9, 2, 3, 5), picking(9, 1, 4).inverted(shown).picked)
  }

  @Test
  fun losingTheLastPickEndsTheSelection() {
    assertEquals(setOf(1), picking(1, 2).kept(setOf(1)).picked)
    assertEquals(Selection(), picking(1, 2).kept(setOf(3)))
    assertTrue(picking().kept(setOf(3)).active, "nothing picked yet")
  }

  @Test
  fun aRangeGoesFromTheLastPickEitherWay() {
    assertEquals(setOf(2, 3, 4), Selection().started(2).through(shown, 4).picked)
    assertEquals(setOf(2, 3, 4), Selection().started(4).through(shown, 2).picked)
    assertEquals(setOf(2, 3, 4, 5), Selection().started(2).through(shown, 4).through(shown, 5).picked)
    assertEquals(setOf(9, 3), Selection().started(9).through(shown, 3).picked, "a filter hides where it began")
  }

  @Test
  fun removingSaysHowMany() {
    assertEquals("Remove 3 manga from your list?", leavingLibrary(3).title)
    assertTrue(leavingLibrary(1).destructive)
    assertFalse(leavingLibrary(1).description.isNullOrEmpty())
  }
}
