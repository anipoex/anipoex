package com.anipoex.shared.sync

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.time.Duration.Companion.days
import kotlinx.serialization.json.Json

internal fun live(json: String, at: Long) = SyncRecord(Json.parseToJsonElement(json), at)

internal fun gone(at: Long, changed: Long = at) = SyncRecord(null, changed, at)

class RecordsTest {
  private fun winner(vararg copies: SyncRecord) = merged(copies.map { mapOf("k" to it) }).getValue("k")

  private fun assertWins(best: SyncRecord, other: SyncRecord) {
    assertEquals(best, winner(best, other))
    assertEquals(best, winner(other, best))
  }

  @Test
  fun theNewerCopyWinsWhateverTheOrder() {
    assertWins(live("\"new\"", 20), live("\"old\"", 10))
    assertWins(gone(15), live("1", 10))
    assertWins(live("1", 30), gone(20))
    assertWins(gone(20, changed = 5), live("1", 10))
  }

  @Test
  fun whatOnlyOneHasIsAdded() {
    val all = merged(listOf(mapOf("a" to live("1", 1)), mapOf("b" to live("2", 0))))
    assertEquals(setOf("a", "b"), all.keys)
  }

  @Test
  fun aValueBeatsARemovalOfTheSameMoment() = assertWins(live("10", 7), gone(7))

  @Test
  fun aTieSettlesTheSameOnEveryDevice() {
    assertWins(live("\"phone\"", 7), live("\"mac\"", 7))
    // As the Expo app reads them: by the text with its keys in order.
    assertWins(live("""{"reason":"outdated","at":1}""", 7), live("""{"at":1,"reason":"other"}""", 7))
    assertWins(gone(10, changed = 5), gone(10, changed = 3))
  }

  @Test
  fun aNumberIsTheSameWithOrWithoutDecimals() {
    val plain = live("""{"b":{"latest":12},"a":1}""", 7)
    val typed = live("""{"a":1,"b":{"latest":12.0}}""", 7)
    assertEquals(plain.canonical(), typed.canonical())
    assertEquals("\"12.0\"", canonical(Json.parseToJsonElement("\"12.0\"")))
  }

  @Test
  fun anOldRemovalIsDropped() {
    val now = 100.days.inWholeMilliseconds
    val records =
      mapOf("old" to gone(1), "recent" to gone(now - 10), "live" to live("1", 0))
    assertEquals(setOf("recent", "live"), records.purged(now).keys)
    assertEquals(setOf("live"), records.purged(now + 2.days.inWholeMilliseconds, after = 1.days).keys)
  }
}
