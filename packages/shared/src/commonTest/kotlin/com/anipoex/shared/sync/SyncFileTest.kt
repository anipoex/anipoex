package com.anipoex.shared.sync

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class SyncFileTest {
  /** What the Expo app writes. */
  private fun expo(format: Int = 2, kind: String = "phone", more: String = "") =
    """
    {
      "format": $format,
      "device": "k3x9",
      "name": "Galaxy",
      "kind": "$kind",
      "table": "exclusions",
      "records": {
        "21/source-1": {
          "value": {
            "reason": "outdated"
          },
          "updatedAt": 10
        },
        "88/source-2": {
          "updatedAt": 20,
          "deletedAt": 20
        }$more
      }
    }

    """
      .trimIndent()

  @Test
  fun aFileOfExpoReadsAndWritesBackTheSame() {
    val file = assertNotNull(readSyncFile(expo(), "exclusions"))
    assertEquals(listOf("k3x9", "Galaxy", DeviceKind.Phone), listOf(file.device, file.name, file.kind))
    assertEquals(mapOf("21/source-1" to live("""{"reason":"outdated"}""", 10), "88/source-2" to gone(20)), file.records)
    assertEquals(expo(), file.text())
  }

  @Test
  fun theSameRecordsAreTheSameTextInAnyOrder() {
    val one = live("1", 1)
    fun text(records: Records) = SyncFile("a", null, null, "pins", records).text()
    assertEquals(text(mapOf("a" to one, "b" to one)), text(mapOf("b" to one, "a" to one)))
  }

  @Test
  fun aNewerFormatIsLeftAlone() {
    assertNull(readSyncFile(expo(format = 3), "exclusions"))
    assertNull(readSyncFile(expo(format = 0), "exclusions"))
    assertEquals(1, readSyncFile(expo(format = 1), "exclusions")?.format)
  }

  @Test
  fun anotherTableOrBrokenTextIsNoFile() {
    assertNull(readSyncFile(expo(), "pins"))
    for (text in listOf("{", "[]", "", "null", """{"format":2,"device":"a","table":"pins"}""")) {
      assertNull(readSyncFile(text, "pins"), text)
    }
  }

  @Test
  fun aBrokenRecordLeavesTheRest() {
    val bad = """, "a": {"value": 1}, "b": "x", "c": {"updatedAt": 99}, "d": {"value": 1, "updatedAt": "9"}"""
    assertEquals(setOf("21/source-1", "88/source-2"), readSyncFile(expo(more = bad), "exclusions")?.records?.keys)
  }

  @Test
  fun aKindThisVersionLacksIsLeftOut() = assertNull(readSyncFile(expo(kind = "watch"), "exclusions")?.kind)

  @Test
  fun aConflictCopyIsNoSyncFile() {
    assertEquals("anipoex-manual-matches.k3x9.json", syncFileName("manual-matches", "k3x9"))
    assertTrue(isSyncFile("anipoex-manual-matches.k3x9.json"))
    val others =
      listOf("anipoex-pins.k3x9-MacBook.json", "anipoex-pins.k3x9.json 2.json", "anipoex-pins.k3x9 (1).json", "notes.json")
    for (name in others) assertFalse(isSyncFile(name), name)
  }
}
