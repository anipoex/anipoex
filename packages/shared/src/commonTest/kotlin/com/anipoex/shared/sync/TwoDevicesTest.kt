package com.anipoex.shared.sync

import com.anipoex.shared.Settings
import com.anipoex.shared.section
import com.anipoex.shared.sources.Exclusion
import com.anipoex.shared.sources.Files
import com.anipoex.shared.sources.ManualMatch
import com.anipoex.shared.sources.Pin
import com.anipoex.shared.sources.Probe
import com.anipoex.shared.sources.SourceMatch
import com.anipoex.shared.sources.SourceStore
import com.anipoex.shared.tracking.Notes
import kotlin.random.Random
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.jsonObject
import okio.FileSystem
import okio.SYSTEM

/** Devices with their real stores, on one gist. */
class TwoDevicesTest {
  private val web = FakeGitHub()
  private val folder = FileSystem.SYSTEM_TEMPORARY_DIRECTORY / "devices-${Random.nextLong()}"
  private var now = 1_000L

  private inner class Device(val id: String, test: TestScope) {
    private val worker = StandardTestDispatcher(test.testScheduler)
    val settings = Settings(Notes())
    val store = SourceStore(Notes(), Files(folder / id, worker = worker), test.backgroundScope)
    private val tables = store.tables + settings.table
    private val stamps = Stamps(Files(folder / id / "sync", worker = worker), tables, test.backgroundScope) { now }
    private val sync = SyncTables(tables, stamps, ThisDevice(id, "$id's name", DeviceKind.Phone)) { now }
    private val target = GistTarget(GitHub(web) { now }, web.token, null, worker) {}

    val kept
      get() = store.state.value

    /** So what comes next is a change, not what was there. */
    suspend fun started() = apply { tables.forEach { stamps.now(it) } }

    suspend fun sync() = sync.sync(target)

    suspend fun retire(device: String = id) = sync.retire(device, target)

    suspend fun exclude(source: String, reason: String) =
      store.judge(1) { it.copy(excluded = it.excluded + (source to Exclusion(reason, now))) }

    suspend fun probe(errored: Boolean, latest: Double = 3.0) =
      store.record(1, "a", Probe("a", "Source a", latest, 3, matched = true, errored = errored, updatedAt = now))
  }

  private fun file(table: String, device: String) = web.sync.files[syncFileName(table, device)].orEmpty()

  private fun records(table: String, device: String) = section(file(table, device)).getValue("records").jsonObject

  /** Another version's, or another app's. */
  private fun put(table: String, device: String, records: String, format: Int = 2) {
    if (web.gists.isEmpty()) web.gist("g", "anipoex-manifest.json" to "{}")
    web.sync.files[syncFileName(table, device)] =
      """{"format":$format,"device":"$device","table":"$table","records":$records}"""
    web.sync.version++
  }

  private fun by(source: String, auto: Boolean = false) = SourceMatch(source, auto = auto).toJson()

  @AfterTest fun clean() = FileSystem.SYSTEM.deleteRecursively(folder, mustExist = false)

  @Test
  fun anEmptySectionIsNoRemoval() = runTest {
    put("settings", "old", """{"localCatalog":{"value":{},"updatedAt":0}}""")
    val phone = Device("phone", this).started()
    phone.sync()
    now += 1_000
    val before = web.asked.count { it.method == "PATCH" }
    phone.sync()
    assertEquals(section("""{"value":{},"updatedAt":0}"""), records("settings", "phone")["localCatalog"])
    assertEquals(before, web.asked.count { it.method == "PATCH" })
  }

  @Test
  fun aSectionRemovedElsewhereStaysRemoved() = runTest {
    val phone = Device("phone", this).started()
    phone.settings.patch("theme", section("""{"mode":"dark"}"""))
    phone.sync()
    put("settings", "old", """{"theme":{"updatedAt":5000,"deletedAt":5000}}""")
    now = 6_000
    repeat(2) { phone.sync() }
    assertEquals(section("""{"updatedAt":5000,"deletedAt":5000}"""), records("settings", "phone")["theme"])
  }

  @Test
  fun twoDevicesEndWithTheSame() = runTest {
    val phone = Device("phone", this).started()
    val mac = Device("mac", this).started()
    phone.store.keepMatch(1, by("a"))
    phone.store.keepManual(1, "a", ManualMatch("/m", "M"))
    mac.store.keepOffset(2, "b", 12)
    mac.settings.patch("sources", section("""{"autoPick":false}"""))
    mac.sync()
    phone.sync()
    assertEquals(2, mac.sync().pulled)
    assertEquals(phone.kept.copy(probes = emptyMap()), mac.kept.copy(probes = emptyMap()))
    assertEquals(mapOf("2" to mapOf("b" to 12)), phone.kept.offsets)
    assertEquals(section("""{"autoPick":false}"""), phone.settings.section("sources"))
    now = 2_000
    phone.store.keepOffset(2, "b", null)
    phone.store.keepMatch(1, by("c"))
    phone.sync()
    mac.sync()
    assertEquals(emptyMap(), mac.kept.offsets)
    assertEquals(by("c"), mac.kept.matches["1"])
  }

  @Test
  fun onlyFilesThatChangedAreWritten() = runTest {
    val phone = Device("phone", this).started()
    val mac = Device("mac", this).started()
    phone.store.keepOffset(1, "a", 3)
    phone.sync()
    mac.sync()
    mac.sync()
    phone.sync()
    web.asked.clear()
    mac.sync()
    phone.sync()
    assertFalse(web.asked.any { it.method == "PATCH" })
    phone.store.keepOffset(1, "a", 4)
    phone.sync()
    val written = web.asked.single { it.method == "PATCH" }.body.orEmpty()
    assertEquals(setOf("anipoex-chapter-offsets.phone.json"), section(written).getValue("files").jsonObject.keys)
  }

  @Test
  fun filesTheGistLostAreWrittenAgain() = runTest {
    val phone = Device("phone", this).started()
    phone.store.keepOffset(1, "a", 3)
    phone.sync()
    web.gists.clear()
    phone.sync()
    assertContains(file("chapter-offsets", "phone"), "1/a")
  }

  @Test
  fun aFailedWriteIsTriedAgainWhole() = runTest {
    val phone = Device("phone", this).started()
    phone.store.keepOffset(1, "a", 3)
    web.answer = { if (it.method == "PATCH") offline(it) else null }
    assertFailsWith<SyncProblem> { phone.sync() }
    web.answer = { null }
    phone.sync()
    assertContains(file("chapter-offsets", "phone"), "1/a")
  }

  @Test
  fun aPickByHandBeatsAScansHoweverOld() = runTest {
    val phone = Device("phone", this).started()
    val mac = Device("mac", this).started()
    mac.store.keepMatch(1, by("a"))
    mac.sync()
    now = 5_000
    phone.store.keepMatch(1, by("b", auto = true))
    phone.sync()
    assertEquals(by("a"), phone.kept.matches["1"])
  }

  @Test
  fun aFailedReadStaysHere() = runTest {
    val phone = Device("phone", this).started()
    val mac = Device("mac", this).started()
    mac.probe(errored = false)
    mac.sync()
    phone.sync()
    now = 5_000
    phone.probe(errored = true)
    phone.exclude("a", "error-found")
    phone.sync()
    mac.sync()
    assertEquals(false, mac.kept.probes(1)["a"]?.errored)
    assertEquals(true, phone.kept.probes(1)["a"]?.errored)
    assertEquals(emptyMap(), mac.kept.excluded)
    assertFalse("error-found" in file("exclusions", "phone"))
    assertEquals("1000", "${records("probes", "phone").getValue("1/a").jsonObject["updatedAt"]}")
  }

  /** The first versions published every pick and check. */
  @Test
  fun whatOnlyTheOtherDeviceKeepsIsNotTaken() = runTest {
    val phone = Device("phone", this).started()
    put("matches", "old", """{"1":{"value":${by("a", auto = true)},"updatedAt":9}}""")
    phone.sync()
    assertEquals(emptyMap(), phone.kept.matches)
    assertEquals(emptySet(), records("matches", "phone").keys)
  }

  @Test
  fun aChoiceMadeAgainKeepsItsNewDate() = runTest {
    val phone = Device("phone", this).started()
    phone.store.keepOffset(1, "a", 3)
    phone.sync()
    for (offset in listOf(4, 3)) {
      now += 1_000
      phone.store.keepOffset(1, "a", offset)
      assertEquals(offset, phone.kept.offsets(1)["a"])
      phone.started()
    }
    phone.sync()
    assertEquals("3000", "${records("chapter-offsets", "phone").getValue("1/a").jsonObject["updatedAt"]}")
  }

  /** A scan picks again after the user took theirs off: the removal is still news elsewhere. */
  @Test
  fun aScansPickKeepsTheRemovalItOutlivedPublished() = runTest {
    val phone = Device("phone", this).started()
    val mac = Device("mac", this).started()
    mac.store.keepMatch(1, by("a"))
    mac.sync()
    phone.sync()
    now = 2_000
    mac.store.keepMatch(1, null)
    mac.sync()
    phone.sync()
    now = 3_000
    mac.store.keepMatch(1, by("b", auto = true))
    mac.sync()
    assertEquals(by("b", auto = true), mac.kept.matches["1"])
    assertEquals(section("""{"updatedAt":2000,"deletedAt":2000}"""), records("matches", "mac")["1"])
    now = 4_000
    mac.store.keepMatch(1, null)
    mac.sync()
    assertEquals(section("""{"updatedAt":2000,"deletedAt":2000}"""), records("matches", "mac")["1"])
  }

  /** The Expo app has fields and values this version doesn't. */
  @Test
  fun whatThisVersionCantReadIsNeverLost() = runTest {
    val phone = Device("phone", this).started()
    val more = """{"value":{"updatedAt":10,"note":"mine"},"updatedAt":10}"""
    val odd = """{"value":{"since":10},"updatedAt":10}"""
    put("pins", "expo", """{"1/a":$more,"1/b":$odd,"odd":$odd}""")
    repeat(2) { phone.sync() }
    assertEquals(mapOf("1" to mapOf("a" to Pin(10))), phone.kept.pins)
    assertEquals(section("""{"1/a":$more,"1/b":$odd,"odd":$odd}"""), records("pins", "phone"))
    web.asked.clear()
    phone.sync()
    assertFalse(web.asked.any { it.method == "PATCH" })
  }

  @Test
  fun filesOfOtherTablesAndVersionsAreLeftAlone() = runTest {
    val phone = Device("phone", this).started()
    phone.store.keepOffset(1, "a", 3)
    put("reading-positions", "expo", """{"1":{"value":{"page":2},"updatedAt":1}}""")
    put("pins", "later", """{"1/a":{"value":{"updatedAt":1},"updatedAt":1}}""", format = 3)
    val before = web.sync.files.toMap()
    phone.sync()
    assertEquals(before, web.sync.files.filterKeys { it in before })
    assertEquals(emptyMap(), phone.kept.pins)
  }

  @Test
  fun theDevicesAreListedWithTheirLastChange() = runTest {
    val phone = Device("phone", this).started()
    now = 7_000
    phone.store.keepOffset(1, "a", 3)
    phone.sync()
    put("pins", "old", """{"1/a":{"updatedAt":2,"deletedAt":9}}""", format = 1)
    put("probes", "old", "{}")
    val devices = phone.sync().devices.associateBy { it.id }
    assertEquals(SyncDevice("phone", "phone's name", DeviceKind.Phone, 7_000, 2), devices["phone"])
    assertEquals(SyncDevice("old", null, null, 9, 1), devices["old"])
  }

  @Test
  fun aDeviceLeavesOnlyWhenNothingIsLost() = runTest {
    val phone = Device("phone", this).started()
    val mac = Device("mac", this).started()
    mac.sync()
    phone.store.keepOffset(1, "a", 3)
    phone.sync()
    assertFalse(phone.retire(), "only the phone has it")
    assertTrue(file("chapter-offsets", "phone").isNotEmpty())
    mac.sync()
    assertTrue(mac.retire("phone"))
    assertFalse(web.sync.files.keys.any { "phone" in it })
    assertTrue(mac.retire(), "the last one takes its files")
    assertEquals(setOf("anipoex-manifest.json"), web.sync.files.keys)
  }

  @Test
  fun anotherAppsTablesCountToo() = runTest {
    val phone = Device("phone", this).started()
    phone.sync()
    put("reading-positions", "expo", """{"1":{"value":{"page":2},"updatedAt":1}}""")
    assertFalse(phone.retire("expo"))
    put("reading-positions", "other", """{"1":{"updatedAt":3,"deletedAt":3}}""")
    assertTrue(phone.retire("expo"))
    put("pins", "later", "{}", format = 3)
    assertFalse(phone.retire("later"), "it can't tell what is in it")
  }

  @Test
  fun aChangeBeatsTheOneItReplacesWhateverTheClocksSay() = runTest {
    val phone = Device("phone", this).started()
    val mac = Device("mac", this).started()
    now = 900_000
    mac.store.keepOffset(1, "a", 3)
    mac.sync()
    phone.sync()
    now = 2_000
    phone.store.keepOffset(1, "a", 7)
    phone.sync()
    mac.sync()
    assertEquals(mapOf("a" to 7), mac.kept.offsets(1))
  }

  @Test
  fun aRemovalEveryoneHasSeenKeepsNoDevice() = runTest {
    val phone = Device("phone", this).started()
    now = KEPT_AFTER_REMOVAL.inWholeMilliseconds * 2
    phone.sync()
    put("pins", "old", """{"1/a":{"updatedAt":9,"deletedAt":9}}""")
    assertTrue(phone.retire("old"))
    put("pins", "old", """{"1/a":{"updatedAt":$now,"deletedAt":$now}}""")
    assertFalse(phone.retire("old"))
  }

  @Test
  fun anOldRemovalIsNoLongerPublished() = runTest {
    val phone = Device("phone", this).started()
    phone.store.keepOffset(1, "a", 3)
    phone.store.keepOffset(1, "b", 3)
    phone.sync()
    phone.store.keepOffset(1, "a", null)
    phone.sync()
    assertTrue("1/a" in records("chapter-offsets", "phone"))
    now += KEPT_AFTER_REMOVAL.inWholeMilliseconds + 1
    phone.sync()
    assertEquals(setOf("1/b"), records("chapter-offsets", "phone").keys)
    assertNull(phone.kept.offsets(1)["a"])
  }
}
