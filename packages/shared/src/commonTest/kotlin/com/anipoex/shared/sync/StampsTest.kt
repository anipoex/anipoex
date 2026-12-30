package com.anipoex.shared.sync

import com.anipoex.shared.Settings
import com.anipoex.shared.section
import com.anipoex.shared.sources.DESELECTED
import com.anipoex.shared.sources.Files
import com.anipoex.shared.sources.ManualMatch
import com.anipoex.shared.sources.Pin
import com.anipoex.shared.sources.Reason
import com.anipoex.shared.sources.SourceMatch
import com.anipoex.shared.sources.SourcesSetup
import com.anipoex.shared.sources.chapters
import com.anipoex.shared.sources.detail
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.days
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonElement
import okio.FileSystem
import okio.SYSTEM

class StampsTest : SourcesSetup() {
  private lateinit var stamps: Stamps

  private fun table(name: String) = (kept.tables + Settings(notes).table).first { it.name == name }

  private suspend fun TestScope.started() {
    open()
    stamps = Stamps(Files(folder / "sync"), kept.tables, backgroundScope) { now }
    stamps.catchUp()
  }

  private suspend fun stamp(name: String, key: String) = stamps.now(table(name)).stamps[key]

  private suspend fun pull(name: String, key: String, json: String?, at: Long) =
    take(table(name), mapOf(key to SyncRecord(json?.let(::section), at, at.takeIf { json == null })))

  private suspend fun <T : Any> take(table: SyncTable<T>, won: Records) = stamps.apply(table, table.read(), won)

  @Test
  fun aChangeIsDatedAndARemovalLeavesAMark() = runTest {
    started()
    now = 5
    kept.keepManual(1, "a", ManualMatch("/m/1", "One"))
    kept.keepMatch(1, SourceMatch("a").toJson())
    assertEquals(Stamp(5), stamp("manual-matches", "1/a"))
    assertEquals(Stamp(5), stamp("matches", "1"))
    now = 9
    kept.keepManual(1, "a", null)
    kept.keepMatch(1, null)
    assertEquals(Stamp(9, 9), stamp("manual-matches", "1/a"))
    assertEquals(Stamp(9, 9), stamp("matches", "1"))
  }

  @Test
  fun onlyWhatChangedIsDated() = runTest {
    started()
    kept.keepOffset(1, "a", 300)
    stamps.catchUp()
    now = 8
    kept.keepOffset(1, "b", 0)
    assertEquals(Stamp(8), stamp("chapter-offsets", "1/b"))
    assertEquals(Stamp(1), stamp("chapter-offsets", "1/a"))
  }

  @Test
  fun changesAreDatedByThemselvesAndKept() = runTest {
    started()
    now = 7
    kept.judge(1) { it.decide("a", Reason.Other, now) }
    val files = Files(folder / "sync")
    until { listOf("pins", "exclusions").all { FileSystem.SYSTEM.exists(folder / "sync" / "$it.json") } }
    now = 20
    val again = Stamps(files, kept.tables, backgroundScope) { now }
    again.catchUp()
    assertEquals(Stamp(7), again.now(table("pins")).stamps["1/a"])
  }

  @Test
  fun aSettingIsDatedByItself() = runTest {
    val settings = Settings(notes)
    stamps = Stamps(Files(folder / "sync"), listOf(settings.table), backgroundScope) { now }
    stamps.now(settings.table)
    settle()
    now = 7
    settings.patch("sources", section("""{"autoPick":false}"""))
    until { FileSystem.SYSTEM.exists(folder / "sync" / "settings.json") }
    assertEquals(mapOf("sources" to Stamp(7)), stamps.now(settings.table).stamps)
  }

  /** By then every device has seen it. */
  @Test
  fun anOldRemovalIsForgotten() = runTest {
    started()
    pull("pins", "1/a", null, 1)
    pull("pins", "1/b", """{"updatedAt":1}""", 1)
    now = 91.days.inWholeMilliseconds
    val again = Stamps(Files(folder / "sync"), kept.tables, backgroundScope) { now }
    again.catchUp()
    assertEquals(setOf("1/b"), again.now(table("pins")).stamps.keys)
  }

  @Test
  fun whatOnlyThisDeviceFoundIsLocal() = runTest {
    started()
    fun <T : Any> local(table: SyncTable<T>, json: String) = table.isLocal(table.decode(section(json))!!)
    assertTrue(local(table("exclusions"), """{"reason":"error-found","updatedAt":1}"""))
    assertFalse(local(table("exclusions"), """{"reason":"outdated","updatedAt":1}"""))
    val probe = """"provider":"a","providerName":"A","latest":1,"count":1,"matched":true,"updatedAt":1"""
    assertTrue(local(table("probes"), """{$probe,"errored":true}"""))
    assertFalse(local(table("probes"), """{$probe,"errored":false}"""))
  }

  @Test
  fun whatASyncWritesIsNotDatedAgain() = runTest {
    started()
    now = 50
    pull("chapter-offsets", "1/a", null, 4)
    pull("exclusions", "1/a", """{"reason":"other","updatedAt":3}""", 3)
    assertEquals(Stamp(3), stamp("exclusions", "1/a"))
    assertTrue(kept.state.value.judged(1).excludes("a"))
    pull("exclusions", "1/a", null, 6)
    assertEquals(Stamp(6, 6), stamp("exclusions", "1/a"))
    assertEquals(emptyMap(), kept.state.value.excluded)
    assertEquals(Stamp(4, 4), stamp("chapter-offsets", "1/a"))
  }

  @Test
  fun aChangeMadeWhileASyncWritesIsDatedAndStays() = runTest {
    started()
    kept.keepMatch(1, SourceMatch("a").toJson())
    stamps.catchUp()
    suspend fun <T : Any> late(table: SyncTable<T>) {
      val seen = table.read()
      now = 30
      kept.keepMatch(1, DESELECTED)
      stamps.apply(table, seen, mapOf("1" to SyncRecord(SourceMatch("b").toJson(), 20)))
    }
    late(table("matches"))
    assertEquals(DESELECTED, kept.state.value.matches["1"])
    assertEquals(Stamp(30), stamp("matches", "1"))
  }

  @Test
  fun whatWasThereBeforeCountsAsOldest() = runTest {
    open()
    kept.keepMatch(1, SourceMatch("a").toJson())
    stamps = Stamps(Files(folder / "sync"), kept.tables, backgroundScope) { now }
    assertNull(stamp("matches", "1"))
  }

  @Test
  fun aRemovalOfALocalRecordStaysHere() = runTest {
    started()
    kept.keepMatch(1, SourceMatch("a", auto = true).toJson())
    kept.keepMatch(2, SourceMatch("a").toJson())
    stamps.catchUp()
    now = 6
    kept.keepMatch(1, null)
    kept.keepMatch(2, null)
    assertEquals(Stamp(6, 6, local = true), stamp("matches", "1"))
    assertEquals(Stamp(6, 6), stamp("matches", "2"))
  }

  @Test
  fun aPulledPickLoadsInTheOpenManga() = runTest {
    val sources = open()
    stamps = Stamps(Files(folder / "sync"), kept.tables, backgroundScope) { now }
    opened.value = detail(1, "One")
    pull("matches", "1", """{"sourceId":"b","manga":{"url":"/m/One","title":"One","thumbnailUrl":null}}""", 3)
    sources.shows(3, 2, 1)
    assertEquals("b", sources.state.value.chosen?.id)
    assertTrue(stored().orEmpty().contains("/m/One"), "the same after a restart")
  }

  /** What the Expo app stores, each field it has. */
  @Test
  fun everyStoreReadsAndWritesExposRecordsWithoutLoss() = runTest {
    started()
    val probe =
      """"provider":"a","providerName":"Source a","latest":12.5,"count":12,"matched":true,"errored":false,"updatedAt":9"""
    val expo =
      listOf(
        "matches" to """{"sourceId":"a","manga":{"url":"/m","title":"M","thumbnailUrl":null,"memo":null}}""",
        "matches" to """{"deselected":true}""",
        "manual-matches" to """{"url":"/m","title":"M","thumbnailUrl":null,"memo":"{}","by":"title"}""",
        "prequels" to
          """{"start":-5,"chapters":40,"sequel":true,"prequels":[{"id":2,"titles":["A"],"chapters":81,"start":1,"end":2}]}""",
        "exclusions" to """{"reason":"outdated","updatedAt":9,"deletedAt":9}""",
        "pins" to """{"updatedAt":9}""",
        "probes" to """{$probe,"gaps":[4,2],"offset":3,"end":40,"beyond":41,"unsure":true}""",
        "probes" to """{$probe,"error":"Down"}""",
      )
    for ((name, json) in expo) assertEquals(canonical(section(json)), roundTrip(table(name), section(json)), name)
  }

  private fun <T : Any> roundTrip(table: SyncTable<T>, json: JsonElement) =
    table.decode(json)?.let { canonical(table.encode(it)) }

  /** The Expo app has manga of the device's own, which have no AniList id. */
  @Test
  fun aKeyOrAValueThisVersionLacksDoesNoHarm() = runTest {
    started()
    pull("pins", "local:x/a", """{"updatedAt":2}""", 2)
    pull("pins", "1/a", """{"updatedAt":"soon"}""", 9)
    pull("pins", "1", """{"updatedAt":9}""", 9)
    assertEquals(mapOf("local:x" to mapOf("a" to Pin(2))), kept.state.value.pins)
    assertNull(stamp("pins", "1/a"))
  }

  @Test
  fun theSeasonsPulledCountTheOpenManga() = runTest {
    answers["chapters a"] = { chapters(*IntArray(15) { 15 - it }) }
    val sources = open()
    stamps = Stamps(Files(folder / "sync"), kept.tables, backgroundScope) { now }
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    sources.shows(*IntArray(15) { 15 - it })
    pull("prequels", "1", """{"chapters":5,"prequels":[{"id":2,"titles":["Zero"],"chapters":10}]}""", 1)
    sources.shows(5, 4, 3, 2, 1)
  }
}
