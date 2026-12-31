package com.anipoex.shared.reader

import com.anipoex.shared.tracking.Notes
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json

internal fun position(
  number: Double = 10.0,
  page: Int = 8,
  offset: Double = 0.4,
  chapter: String = "/c/10",
  source: String = "a",
  pages: Int = 40,
  scanlator: String? = null,
) = Position(source, chapter, number, scanlator, page, pages, offset)

class PositionsTest {
  private val notes = Notes()
  private var now = 1L

  private fun positions() = Positions(notes) { now }

  @Test
  fun aPageSurvivesARestart() {
    positions().keep(1, position())
    assertEquals(position().copy(readAt = 1), positions()[1])
  }

  @Test
  fun theTopOfAnEarlierChapterNeverReplacesAPage() {
    val positions = positions()
    positions.keep(1, position())
    positions.keep(1, position(9.0, page = 1, offset = 0.0, chapter = "/c/9"))
    positions.keep(1, position(-1.0, page = 1, offset = 0.0, chapter = "/c/extra"))
    positions.keep(1, position(page = 1, offset = 0.0))
    assertEquals(8, positions[1]?.page)
  }

  @Test
  fun theTopOfALaterChapterDoes() {
    val positions = positions()
    positions.keep(1, position())
    positions.keep(1, position(11.0, page = 1, offset = 0.0, chapter = "/c/11"))
    assertEquals("/c/11", positions[1]?.chapterId)
  }

  @Test
  fun aPageOfAnEarlierChapterDoesToo() {
    val positions = positions()
    positions.keep(1, position())
    positions.keep(1, position(9.0, page = 2, offset = 0.0, chapter = "/c/9"))
    assertEquals("/c/9", positions[1]?.chapterId)
  }

  @Test
  fun theSamePlaceIsNoChange() {
    val positions = positions()
    positions.keep(1, position())
    now = 2
    positions.keep(1, position())
    assertEquals(1, positions[1]?.readAt)
  }

  @Test
  fun onlyTheNamedChapterIsDropped() {
    val positions = positions()
    positions.keep(1, position())
    assertNull(positions.drop(1, "/c/9"))
    assertEquals(8, positions.drop(1, "/c/10")?.page)
    assertNull(positions[1])
    assertNull(positions()[1])
  }

  @Test
  fun whatWasDroppedComesBackAsItWas() {
    val positions = positions()
    positions.keep(1, position())
    val dropped = positions.drop(1)!!
    now = 5
    positions.restore(1, dropped)
    assertEquals(dropped, positions[1])
  }

  @Test
  fun aReadChaptersPageIsOver() {
    assertTrue(position().isOver(10))
    assertFalse(position().isOver(9))
    assertFalse(position(-1.0).isOver(50))
  }

  @Test
  fun offTheListOnlyTheEndOfTheLastPageReadsIt() {
    assertTrue(position(page = 40, offset = 0.95).isOver(null))
    assertFalse(position(page = 1, pages = 1, offset = 0.3).isOver(null))
    assertFalse(position(page = 39, offset = 0.95).isOver(null))
  }

  @Test
  fun theExpoAppsRecordIsRead() = runTest {
    val place = """"sourceId":"a","chapterId":"/c/10","number":10,"scanlator":null"""
    val stored = """{$place,"page":1,"pages":40,"offset":null,"readAt":7}"""
    notes.write("reading-positions", """{"21":$stored,"local:abc":$stored,"22":{"page":"x"}}""")
    val positions = positions()
    assertEquals(position(page = 1, offset = 0.0).copy(readAt = 7), positions[21])
    assertFalse(positions[21]!!.pastTop)
    assertEquals(setOf("21", "local:abc"), positions.read().keys)
    assertEquals(positions[21], positions.decode(positions.encode(positions[21]!!)))
    assertNull(positions.decode(Json.parseToJsonElement("""{"page":2}""")))
  }

  @Test
  fun anotherDevicesPageIsTakenUnlessThisOneMoved() = runTest {
    val positions = positions()
    positions.keep(1, position())
    val seen = positions.read()
    val theirs = position(12.0, chapter = "/c/12")
    assertEquals(setOf("1", "2"), positions.write(seen, mapOf("1" to theirs, "2" to theirs)))
    assertEquals(theirs, positions[1])
    assertEquals(emptySet(), positions.write(seen, mapOf("1" to null)))
    assertEquals(theirs, positions()[1])
  }
}
