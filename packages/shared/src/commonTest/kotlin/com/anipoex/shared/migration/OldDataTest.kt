package com.anipoex.shared.migration

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlin.test.assertSame
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

class OldDataTest {
  private val written =
    """{"version":1,"writtenAt":1798416000000,"tables":{"settings":{"version":3,"theme":{"family":"maple"}},""" +
      """"source-matches":{"30001":{"sourceId":"source-1","auto":true}},"search-history":["one","dos \u2028 三"]}}"""

  @Test
  fun readsWhatTheCurrentAppWrites() {
    val tables = assertIs<OldData.Found>(readOldData(written, null)).tables
    assertEquals(setOf("settings", "source-matches", "search-history"), tables.keys)
    assertEquals(3, tables.getValue("settings").jsonObject.getValue("version").jsonPrimitive.int)
  }

  @Test
  fun noFileIsNone() = assertSame(OldData.None, readOldData(null, null))

  @Test
  fun aCutFileIsUnreadable() {
    for (length in written.indices) {
      assertSame(OldData.Unreadable, readOldData(written.take(length), null), "cut at $length")
    }
  }

  @Test
  fun aNewerVersionIsUnreadable() =
    assertSame(OldData.Unreadable, readOldData(written.replaceFirst(""""version":1""", """"version":2"""), null))

  @Test
  fun aFileOfAnotherShapeIsUnreadable() {
    for (text in listOf("null", "[]", "{}", """{"version":1}""", """{"version":1,"tables":[]}""", """{"version":{},"tables":{}}""")) {
      assertSame(OldData.Unreadable, readOldData(text, null), text)
    }
  }

  @Test
  fun aSaveCutBeforeItsRenameIsRead() {
    assertIs<OldData.Found>(readOldData(null, written))
    assertSame(OldData.Unreadable, readOldData(null, written.dropLast(1)))
  }

  @Test
  fun aSaveCutHalfwayLeavesTheLastGoodOne() {
    assertIs<OldData.Found>(readOldData(written, written.take(40)))
  }
}
