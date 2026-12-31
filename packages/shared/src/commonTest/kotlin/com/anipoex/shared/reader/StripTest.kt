package com.anipoex.shared.reader

import kotlin.test.Test
import kotlin.test.assertEquals

class StripTest {
  /** At 100 wide: 200, 50 and 1,000 tall. */
  private fun strip() =
    Strip(3).apply {
      width = 100.0
      measured(0, 2.0)
      measured(1, 0.5)
      measured(2, 10.0)
    }

  @Test
  fun pagesLieOneUnderAnother() {
    val strip = strip()
    assertEquals(listOf(0.0, 200.0, 250.0), List(3, strip::top))
    assertEquals(1250.0, strip.height)
    strip.width = 200.0
    assertEquals(listOf(0.0, 400.0, 500.0, 2500.0), List(3, strip::top) + strip.height)
  }

  @Test
  fun aPlaceIsItsPageAndHowFarDownIt() {
    val strip = strip()
    assertEquals(Spot(1, 0.5), strip.at(100.0))
    assertEquals(Spot(2, 0.0), strip.at(200.0))
    assertEquals(Spot(3, 0.75), strip.at(1000.0))
    listOf(Spot(1, 0.5), Spot(2, 0.0), Spot(3, 0.75)).forEach { assertEquals(it, strip.at(strip.y(it))) }
  }

  @Test
  fun theLastLinesOfAPageAreAPlaceToo() {
    val strip = strip()
    listOf(199.5, 1249.5, 1400.0).forEach { assertEquals(it, strip.y(strip.at(it)), 1e-9) }
  }

  @Test
  fun aPlaceStaysOnItsPageWhenTheOnesAboveChange() {
    val strip = strip()
    val spot = strip.at(1000.0)
    strip.measured(0, 4.0)
    assertEquals(1200.0, strip.y(spot))
  }

  @Test
  fun aboveItIsTheStartAndPastItTheLastPage() {
    assertEquals(Spot(), strip().at(-80.0))
    assertEquals(Spot(3, 4.75), strip().at(5000.0))
    assertEquals(0.0, Strip(3).at(0.0).offset)
  }

  @Test
  fun tellsThePagesInAStretch() {
    val strip = strip()
    assertEquals(0..0, strip.between(-50.0, 199.0))
    assertEquals(0..2, strip.between(199.0, 251.0))
    assertEquals(2..2, strip.between(900.0, 9000.0))
  }
}
