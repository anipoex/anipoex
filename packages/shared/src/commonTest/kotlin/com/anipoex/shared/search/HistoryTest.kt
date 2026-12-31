package com.anipoex.shared.search

import com.anipoex.shared.Memory
import kotlin.test.Test
import kotlin.test.assertEquals

class HistoryTest {
  private val saved = Memory()
  private val history = History(saved)

  private fun remember(vararg texts: String) = texts.forEach(history::remember)

  @Test
  fun theNewestGoesFirstAndTheSameTextCountsOnce() {
    remember("Moon", "sun", " MOON ")
    assertEquals(listOf("MOON", "sun"), history.state.value)
    assertEquals(listOf("MOON", "sun"), History(saved).state.value, "after a restart")
  }

  @Test
  fun onlyTenAreKept() {
    remember(*Array(12) { "text $it" })
    assertEquals((11 downTo 2).map { "text $it" }, history.state.value)
  }

  @Test
  fun aBlankTextIsNeverKept() {
    remember("", "  ")
    assertEquals(emptyList(), history.state.value)
  }

  @Test
  fun theOnesThatHoldTheDraftAreOffered() {
    remember("Blue Moon", "sun", "moonlight")
    assertEquals(listOf("moonlight", "Blue Moon"), history.matching(" MOON"))
    assertEquals(emptyList(), history.matching(" "))
  }

  @Test
  fun clearedItStaysEmpty() {
    remember("moon")
    history.clear()
    assertEquals(emptyList(), History(saved).state.value)
  }

  @Test
  fun whatAnotherBuildLeftIsSkipped() {
    saved.write("search-history", """{"not":"a list"}""")
    assertEquals(emptyList(), History(saved).state.value)
  }
}
