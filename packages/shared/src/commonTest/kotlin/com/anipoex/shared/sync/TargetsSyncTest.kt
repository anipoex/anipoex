package com.anipoex.shared.sync

import com.anipoex.shared.Settings
import com.anipoex.shared.downloads.FakeChapters
import com.anipoex.shared.library.MemoryStore
import com.anipoex.shared.section
import com.anipoex.shared.sources.Files
import com.anipoex.shared.sources.SourceMatch
import com.anipoex.shared.sources.SourceStore
import com.anipoex.shared.tracking.Notes
import kotlin.random.Random
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertContains
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.days
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.currentTime
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okio.FileSystem
import okio.SYSTEM

private const val START = 1_800_000_000_000

/** When a device syncs, and what it says, on a pretend GitHub and pretend folders. */
class TargetsSyncTest {
  private val web = FakeGitHub()
  private val folder = FileSystem.SYSTEM_TEMPORARY_DIRECTORY / "sync-${Random.nextLong()}"

  private val cloud =
    object : Folders {
      val all = mutableMapOf<String, FakeFolder>()
      val closed = mutableListOf<String>()

      override fun keep(picked: String) = picked.also { check(it != "Locked") }

      override fun open(location: String) = all.getOrPut(location) { FakeFolder() }

      override fun chapters(location: String) = FakeChapters()

      override fun name(location: String) = "The $location"

      override fun close(location: String, next: String?) {
        if (location != next) closed += location
      }
    }

  private val shared
    get() = cloud.open("Cloud")

  private inner class Device(
    private val test: TestScope,
    val name: String = "Phone",
    val saved: Notes = Notes(),
    val tokens: MemoryStore = MemoryStore(null),
    val landed: suspend () -> List<String> = { emptyList() },
    val kind: DeviceKind = DeviceKind.Phone,
  ) {
    private val worker = StandardTestDispatcher(test.testScheduler)
    val settings = Settings(saved)
    val store = SourceStore(saved, Files(folder / name, worker = worker), test.backgroundScope)
    private val tables = store.tables + settings.table
    private val clock = { START + test.currentTime }
    private val stamps = Stamps(Files(folder / name / "sync", worker = worker), tables, test.backgroundScope, clock)
    val sync =
      test.backgroundScope.let {
        TargetsSync(web, "client", tokens, saved, settings, tables, stamps, cloud, name, kind, it, landed, clock)
      }
    val said = mutableListOf<String>()

    init {
      test.backgroundScope.launch { sync.said.collect(said::add) }
      test.runCurrent()
    }

    val state
      get() = sync.state.value

    suspend fun connected() = apply { sync.connect().join(); test.settle() }

    suspend fun inFolder(location: String = "Cloud") = apply { sync.useFolder(location).join(); test.settle() }

    fun relaunched() = Device(test, name, saved, tokens, kind = kind)
  }

  private fun TestScope.settle() = runCurrent()

  private val writes
    get() = web.asked.count { it.method == "PATCH" }

  private val reads
    get() = web.asked.count { it.method == "GET" && "/gists/" in it.url }

  private fun file(device: Device, table: String = "chapter-offsets") =
    web.sync.files.entries.find { (file, text) -> table in file && "\"${device.name}\"" in text }?.value.orEmpty()

  @AfterTest fun clean() = FileSystem.SYSTEM.deleteRecursively(folder, mustExist = false)

  @Test
  fun aCodeTypedOnGitHubConnects() = runTest {
    val phone = Device(this)
    web.polls += "authorization_pending"
    val job = phone.sync.connect()
    settle()
    assertEquals(Connecting("ABCD-1234", "https://github.com/login/device"), phone.state.connecting)
    job.join()
    settle()
    assertNull(phone.state.connecting)
    assertEquals(
      SyncAccount("reader", "https://example.org/a.png", "https://gist.github.com/reader/made-0"),
      phone.state.account,
    )
    assertEquals(web.token, phone.tokens.token)
    assertEquals(listOf("Sync is on"), phone.said)
    assertNotNull(phone.state.lastSync)
    assertEquals(listOf("Phone"), phone.state.devices.map { it.title })
    assertFalse(web.token in "${phone.saved.read("github-account")}${phone.saved.read("sync-state")}")
  }

  @Test
  fun aRefusedCodeSaysWhyAndCanBeAskedAgain() = runTest {
    val phone = Device(this)
    web.polls += "access_denied"
    phone.sync.connect().join()
    assertEquals("Access was denied on GitHub", phone.state.connecting?.problem)
    assertNull(phone.state.account)
    phone.connected()
    assertNotNull(phone.state.account)
  }

  @Test
  fun closingTheSheetStopsWaiting() = runTest {
    val phone = Device(this)
    repeat(3) { web.polls += "authorization_pending" }
    phone.sync.connect()
    settle()
    phone.sync.cancelConnect()
    web.asked.clear()
    delay(1.minutes)
    assertNull(phone.state.connecting)
    assertEquals(emptyList(), web.calls)
  }

  @Test
  fun anotherCodeTakesThePlaceOfTheLast() = runTest {
    val phone = Device(this)
    web.polls += "authorization_pending"
    val first = phone.sync.connect()
    settle()
    phone.sync.connect().join()
    settle()
    assertTrue(first.isCancelled)
    assertEquals(listOf("Sync is on"), phone.said)
  }

  @Test
  fun theFirstMergeSaysWhatItBrought() = runTest {
    val mac = Device(this, "Mac").connected()
    mac.store.keepOffset(1, "a", 3)
    mac.sync.now().join()
    val phone = Device(this).connected()
    assertEquals(listOf("Merged with 1 device · 1 change"), phone.said)
    assertEquals(mapOf("a" to 3), phone.store.state.value.offsets(1))
    phone.sync.now().join()
    assertEquals(1, phone.said.size)
    assertEquals(listOf("Phone" to true, "Mac" to false), phone.state.devices.map { it.title to it.current })
  }

  @Test
  fun anOpenedAppSyncsAndRemembersTheLastTime() = runTest {
    val phone = Device(this).connected()
    val last = phone.state.lastSync
    delay(1.seconds)
    web.answer = offline
    val again = phone.relaunched()
    assertEquals(last, again.state.lastSync)
    assertEquals(listOf("Phone"), again.state.devices.map { it.title })
    web.answer = { null }
    val third = phone.relaunched()
    settle()
    assertTrue(third.state.lastSync!! > last!!)
    assertEquals(emptyList(), third.said)
  }

  @Test
  fun whatASyncLeavesToDoIsDoneAfterEachAndSaid() = runTest {
    var times = 0
    val phone = Device(this, landed = { listOf("Done ${++times}") }).connected()
    delay(1.seconds)
    phone.sync.now().join()
    settle()
    assertEquals(listOf("Sync is on", "Done 1", "Done 2"), phone.said)
    web.answer = offline
    phone.sync.now().join()
    settle()
    assertEquals(3, phone.said.size)
  }

  @Test
  fun aBurstOfChangesIsOneSyncAMinuteAtMost() = runTest {
    val phone = Device(this).connected()
    delay(2.minutes)
    web.asked.clear()
    repeat(50) { phone.store.keepOffset(it, "a", 3); delay(1.seconds) }
    assertEquals(1, writes, "3 s after the first")
    delay(20.seconds)
    assertEquals(2, writes)
    assertContains(file(phone), "49/a")
    delay(3.minutes)
    assertEquals(2, writes)
  }

  @Test
  fun leavingTheAppSendsWhatWaits() = runTest {
    val phone = Device(this).connected()
    web.asked.clear()
    phone.sync.left()
    settle()
    assertEquals(emptyList(), web.calls, "nothing waits")
    phone.store.keepOffset(1, "a", 3)
    settle()
    phone.sync.left()
    settle()
    assertContains(file(phone), "1/a")
  }

  /** The store rests between writes, and this one comes in the rest after what a sync just sent. */
  private suspend fun TestScope.changedInARest(phone: Device) {
    delay(2.minutes)
    phone.store.keepOffset(1, "a", 3)
    delay(1.seconds)
    phone.store.keepOffset(1, "a", 4)
    delay(2500.milliseconds)
    assertContains(file(phone), "\"value\": 4")
    phone.store.keepOffset(1, "a", 1)
    settle()
  }

  @Test
  fun leavingTheAppSendsEvenAChangeOfThatMoment() = runTest {
    val phone = Device(this).connected()
    changedInARest(phone)
    phone.sync.left()
    settle()
    assertContains(file(phone), "\"value\": 1")
  }

  @Test
  fun aChangeJustBeforeTheAppIsStoppedStays() = runTest {
    val phone = Device(this).connected()
    changedInARest(phone)
    web.answer = offline
    phone.sync.left()
    settle()
    web.answer = { null }
    val again = phone.relaunched()
    settle()
    assertEquals(mapOf("a" to 1), again.store.state.value.offsets(1))
  }

  @Test
  fun theFirstMergeJoinsTheRepositoriesOfBoth() = runTest {
    val repos = { names: String -> names.map { """{"baseUrl":"https://example.org/$it","name":"$it"}""" } }
    val mac = Device(this, "Mac")
    mac.settings.patch("extensions", section("""{"repos":${repos("ab")}}"""))
    mac.settings.patch("mangaList", section("""{"density":"large","refresh":{"minutes":5}}"""))
    settle()
    mac.connected()
    delay(1.days)
    val phone = Device(this)
    phone.settings.patch("extensions", section("""{"repos":${repos("bc")}}"""))
    phone.settings.patch("mangaList", section("""{"density":"small"}"""))
    settle()
    phone.connected()
    mac.sync.now().join()
    for (device in listOf(phone, mac)) {
      assertEquals(section("""{"repos":${repos("bca")}}"""), device.settings.section("extensions"))
      assertEquals(
        section("""{"density":"small","refresh":{"minutes":5}}"""),
        device.settings.section("mangaList"),
      )
    }
    assertEquals(listOf("Merged with 1 device · 2 changes"), phone.said)

    delay(1.minutes)
    mac.settings.patch("extensions", section("""{"repos":${repos("c")}}"""))
    settle()
    mac.sync.now().join()
    phone.sync.now().join()
    assertEquals(section("""{"repos":${repos("c")}}"""), phone.settings.section("extensions"), "only the first")
  }

  @Test
  fun theFirstMergeKeepsARepositoryOnlyTheOlderListHas() = runTest {
    val a = """{"indexUrl":"https://example.org/a/repo.json","baseUrl":"https://example.org/a"}"""
    val both = section("""{"repos":[$a,{"baseUrl":"https://example.org/b"}]}""")
    val phone = Device(this)
    phone.settings.patch("extensions", both)
    settle()
    delay(1.days)
    val mac = Device(this, "Mac")
    mac.settings.patch("extensions", section("""{"repos":[{"baseUrl":"https://example.org/a"}]}"""))
    settle()
    mac.connected()
    phone.connected()
    mac.sync.now().join()
    val names = listOf("https://example.org/a", "https://example.org/b")
    for (device in listOf(phone, mac)) {
      val repos = device.settings.section("extensions").getValue("repos").jsonArray
      assertEquals(names, repos.map { it.jsonObject.getValue("baseUrl").jsonPrimitive.content })
    }
  }

  @Test
  fun anOpenAppLooksForChangesAsOftenAsChosen() = runTest {
    val phone = Device(this).connected()
    web.asked.clear()
    delay(5.minutes + 1.seconds)
    assertEquals(1, reads)
    phone.sync.every(1)
    delay(3.minutes + 1.seconds)
    assertEquals(4, reads)
    phone.sync.every(0)
    web.asked.clear()
    delay(1.days)
    assertEquals(0, reads)
    assertEquals(0, phone.relaunched().state.minutes)
  }

  @Test
  fun anAppBehindDoesntLookAndSyncsWhenItComesBack() = runTest {
    val phone = Device(this).connected()
    phone.sync.left()
    web.asked.clear()
    delay(1.days)
    assertEquals(0, reads)
    phone.sync.cameBack()
    settle()
    assertEquals(1, reads)
  }

  @Test
  fun twoSyncsNeverOverlap() = runTest {
    val phone = Device(this).connected()
    val gate = CompletableDeferred<Unit>()
    web.asked.clear()
    web.answer = { gate.await(); null }
    val first = phone.sync.now()
    settle()
    assertTrue(phone.state.busy)
    val more = List(3) { phone.sync.now() }
    settle()
    assertEquals(1, reads)
    gate.complete(Unit)
    first.join()
    more.forEach { it.join() }
    assertEquals(2, reads)
    assertFalse(phone.state.busy)
  }

  @Test
  fun offlineIsNoFailureAndCatchesUpSoon() = runTest {
    val phone = Device(this).connected()
    val last = phone.state.lastSync
    delay(1.minutes)
    web.answer = offline
    phone.store.keepOffset(1, "a", 3)
    phone.store.keepOffset(2, "a", 3)
    phone.settings.patch("theme", section("""{"mode":"dark"}"""))
    phone.store.keepMatch(1, SourceMatch("a", auto = true).toJson())
    settle()
    phone.store.keepMatch(1, null)
    phone.store.keepMatch(2, SourceMatch("a", auto = true).toJson())
    delay(5.seconds)
    assertNull(phone.state.problem)
    assertEquals(last, phone.state.lastSync)
    assertEquals("Waiting for connection · 1 setting · 2 chapter offsets", phone.state.status())
    phone.store.keepOffset(3, "a", 3)
    settle()
    assertEquals("1 setting · 3 chapter offsets", phone.state.waiting)
    web.answer = { null }
    delay(1.minutes)
    assertContains(file(phone), "1/a")
    assertEquals("Synced just now", phone.state.status(START + currentTime))
  }

  @Test
  fun aConnectionThatReturnsIsNoticedInAMinute() = runTest {
    val phone = Device(this).connected()
    val last = phone.state.lastSync!!
    web.answer = offline
    phone.sync.now().join()
    web.answer = { null }
    delay(1.minutes + 1.seconds)
    assertTrue(phone.state.lastSync!! > last)
  }

  @Test
  fun connectingAgainDoesntWaitForAnOldLimit() = runTest {
    val phone = Device(this).connected()
    web.answer = { HttpAnswer(429, mapOf("retry-after" to "600"), "") }
    phone.sync.now().join()
    web.answer = { null }
    phone.sync.disconnect().join()
    phone.connected()
    assertNotNull(phone.state.lastSync)
  }

  @Test
  fun anotherGistIsAFirstMerge() = runTest {
    val phone = Device(this).connected()
    web.gists.clear()
    web.gist("other", "anipoex-manifest.json" to "{}")
    phone.connected()
    assertEquals(listOf("Sync is on", "Sync is on"), phone.said)
    assertEquals("https://gist.github.com/reader/other", phone.state.account?.gistUrl)
  }

  @Test
  fun aLimitWaitsUntilItsTime() = runTest {
    val phone = Device(this).connected()
    web.answer = { HttpAnswer(429, mapOf("retry-after" to "600"), "") }
    phone.sync.now().join()
    assertEquals("GitHub asked to wait; it tries again later", phone.state.problem)
    web.asked.clear()
    phone.sync.now().join()
    phone.sync.cameBack()
    delay(8.minutes)
    assertEquals(emptyList(), web.calls)
    web.answer = { null }
    delay(5.minutes)
    assertNull(phone.state.problem)
  }

  @Test
  fun aRevokedAccessAsksToReconnectAndGoesOn() = runTest {
    val phone = Device(this).connected()
    phone.store.keepOffset(1, "a", 3)
    phone.tokens.token = "old"
    val again = phone.relaunched()
    settle()
    assertTrue(again.state.revoked)
    assertEquals("GitHub access was revoked", again.state.status())
    again.connected()
    assertFalse(again.state.revoked)
    assertContains(file(again), "1/a")
    assertEquals(emptyList(), again.said, "it isn't the first merge")
  }

  @Test
  fun aLostSignInAsksToReconnect() = runTest {
    val phone = Device(this).connected()
    phone.tokens.token = null
    val again = phone.relaunched()
    settle()
    assertTrue(again.state.revoked)
    assertEquals("reader", again.state.account?.login)
  }

  @Test
  fun disconnectingTakesItsFilesOnceTheOthersHaveThem() = runTest {
    val phone = Device(this).connected()
    val mac = Device(this, "Mac").connected()
    phone.store.keepOffset(1, "a", 3)
    phone.sync.now().join()
    mac.sync.now().join()
    phone.sync.disconnect().join()
    settle()
    assertEquals("Disconnected from the gist · this device's files are off it", phone.said.last())
    assertEquals("", file(phone))
    assertNull(phone.tokens.token)
    assertEquals(SyncState(), phone.state)
    assertEquals(SyncState(), phone.relaunched().state)
    assertEquals(mapOf("a" to 3), phone.store.state.value.offsets(1))
    web.asked.clear()
    phone.store.keepOffset(2, "a", 3)
    phone.sync.now().join()
    delay(10.minutes)
    assertFalse(web.asked.any { it.method == "PATCH" })
  }

  @Test
  fun disconnectingKeepsWhatNoOtherDeviceHas() = runTest {
    val phone = Device(this).connected()
    Device(this, "Mac").connected()
    phone.store.keepOffset(1, "a", 3)
    phone.sync.disconnect().join()
    settle()
    assertContains(phone.said.last(), "stay until the other devices sync its last changes")
    assertContains(file(phone), "1/a")
  }

  @Test
  fun disconnectingOfflineSaysTheFilesStay() = runTest {
    val phone = Device(this).connected()
    web.answer = offline
    phone.sync.disconnect().join()
    settle()
    assertContains(phone.said.last(), "couldn't be removed")
    assertNull(phone.state.account)
  }

  @Test
  fun aDisconnectMidSyncKeepsNoAccount() = runTest {
    val phone = Device(this).connected()
    val gate = CompletableDeferred<Unit>()
    web.gists.clear()
    web.answer = { gate.await(); null }
    phone.sync.now()
    settle()
    val left = phone.sync.disconnect()
    gate.complete(Unit)
    left.join()
    settle()
    assertNull(phone.state.account)
    assertNull(phone.relaunched().state.account)
  }

  @Test
  fun forgettingADeviceLosesNothing() = runTest {
    val old = Device(this, "Old").connected()
    old.store.keepOffset(1, "a", 3)
    old.sync.now().join()
    val phone = Device(this).connected()
    phone.sync.forget(phone.state.devices.single { !it.current }).join()
    settle()
    assertEquals("Forgot Old", phone.said.last())
    assertEquals(listOf("Phone"), phone.state.devices.map { it.title })
    assertEquals("", file(old))
    assertContains(file(phone), "1/a")
    old.sync.now().join()
    phone.sync.now().join()
    web.answer = offline
    phone.sync.forget(phone.state.devices.single { !it.current }).join()
    settle()
    assertEquals("Old stays until this device has synced its last changes. Try again later.", phone.said.last())
    assertEquals(2, phone.state.devices.size)
  }

  @Test
  fun theDevicesSayWhenTheyChanged() {
    val old = SyncedDevice("1", "Old", null, false, lastChange = START, older = true)
    assertEquals("On an older version · Changed 5 minutes ago", old.detail(START + 5.minutes.inWholeMilliseconds))
    assertNull(SyncedDevice("1", "New", null, false, lastChange = 0, older = false).detail(START))
  }

  private fun inCloud(device: Device, table: String = "chapter-offsets") =
    shared.files.entries.find { (file, text) -> table in file && "\"${device.name}\"" in text }?.value.orEmpty()

  @Test
  fun aFolderAloneSyncsWithoutAnAccount() = runTest {
    val mac = Device(this, "Mac").inFolder()
    assertEquals(listOf("Sync is on"), mac.said)
    mac.store.keepOffset(1, "a", 3)
    delay(5.seconds)
    val phone = Device(this).inFolder()
    assertEquals(mapOf("a" to 3), phone.store.state.value.offsets(1))
    assertEquals(listOf("Merged with 1 device · 1 change"), phone.said)
    assertEquals("The Cloud", phone.state.folder?.name)
    assertEquals("Synced just now", phone.state.folder?.status(START + currentTime))
    assertTrue(phone.state.connected)
    assertNull(phone.state.lastSync)
    assertEquals(listOf("Phone", "Mac"), phone.state.devices.map { it.title })
    assertEquals(emptyList(), web.calls)
  }

  @Test
  fun whatAFolderBringsIsFinishedToo() = runTest {
    var times = 0
    val phone = Device(this, landed = { times++; emptyList() }).inFolder()
    assertEquals(1, times)
    delay(1.seconds)
    phone.sync.now().join()
    settle()
    assertEquals(2, times)
  }

  @Test
  fun anOpenedAppGoesOnWithItsFolder() = runTest {
    val phone = Device(this).inFolder()
    val last = phone.state.folder?.lastSync
    delay(1.seconds)
    shared.failures = 1
    val again = phone.relaunched()
    assertEquals(last, again.state.folder?.lastSync)
    assertEquals(listOf("Phone"), again.state.devices.map { it.title })
    assertEquals("The folder can't be opened. Choose it again.", again.state.folder?.problem)
    again.sync.now().join()
    assertNull(again.state.folder?.problem)
    assertEquals(emptyList(), again.said, "it isn't the first merge")
  }

  @Test
  fun aFolderHasNoMinuteBetweenWrites() = runTest {
    val phone = Device(this).inFolder()
    repeat(3) {
      phone.store.keepOffset(it, "a", 3)
      delay(6.seconds)
      assertContains(inCloud(phone), "$it/a")
    }
  }

  @Test
  fun whatOneBringsReachesTheOther() = runTest {
    val mac = Device(this, "Mac").inFolder()
    val pc = Device(this, "PC").connected()
    val phone = Device(this).inFolder().connected()
    mac.store.keepOffset(1, "a", 3)
    mac.sync.now().join()
    pc.store.keepOffset(2, "a", 3)
    pc.sync.now().join()
    repeat(2) { phone.sync.now().join() }
    mac.sync.now().join()
    pc.sync.now().join()
    for (device in listOf(mac, pc, phone))
      assertEquals(setOf("1", "2"), device.store.state.value.offsets.keys, device.name)
    assertEquals(setOf("Phone", "Mac", "PC"), phone.state.devices.map { it.title }.toSet())
  }

  @Test
  fun aGistThatWaitsDoesntStopTheFolder() = runTest {
    val phone = Device(this).inFolder().connected()
    delay(1.seconds)
    web.answer = offline
    phone.store.keepOffset(1, "a", 3)
    phone.sync.now().join()
    assertContains(inCloud(phone), "1/a")
    assertEquals("Waiting for connection · 1 chapter offset", phone.state.status())
    assertNull(phone.state.folder?.problem)
    web.answer = { null }
    delay(1.minutes + 1.seconds)
    assertContains(file(phone), "1/a")
  }

  @Test
  fun aFolderThatFailsDoesntStopTheGist() = runTest {
    Device(this, "Mac").inFolder().sync.every(0)
    val phone = Device(this).inFolder().connected()
    phone.store.keepOffset(1, "a", 3)
    shared.failures = 1
    phone.sync.now().join()
    assertContains(file(phone), "1/a")
    assertNull(phone.state.problem)
    assertNotNull(phone.state.folder?.problem)
    assertEquals(listOf("Phone", "Mac"), phone.state.devices.map { it.title }, "those last seen stay")
    phone.sync.left().join()
    assertContains(inCloud(phone), "1/a", message = "it still waits")
  }

  @Test
  fun stoppingTheFolderGoesOnWithTheGist() = runTest {
    val mac = Device(this, "Mac").inFolder()
    val pc = Device(this, "PC").connected()
    val phone = Device(this).inFolder().connected()
    phone.store.keepOffset(1, "a", 3)
    phone.sync.now().join()
    for (other in listOf(mac, pc)) other.sync.now().join()
    phone.sync.stopFolder().join()
    settle()
    assertEquals("Stopped syncing through the folder · this device's files are off it", phone.said.last())
    assertEquals("", inCloud(phone))
    assertContains(file(phone), "1/a")
    assertNull(phone.state.folder)
    assertNotNull(phone.state.account)
    assertEquals(listOf("Cloud"), cloud.closed)
    assertContains(phone.state.devices.map { it.title }, "PC")
    phone.sync.now().join()
    assertEquals(setOf("Phone", "PC"), phone.state.devices.map { it.title }.toSet())
    mac.sync.left()
    settle()
    shared.asked.clear()
    val again = phone.relaunched()
    again.store.keepOffset(2, "a", 3)
    delay(10.minutes)
    assertEquals(emptyList(), shared.asked)
  }

  @Test
  fun disconnectingGoesOnWithTheFolder() = runTest {
    val phone = Device(this).inFolder().connected()
    phone.sync.disconnect().join()
    assertNull(phone.state.account)
    assertEquals("The Cloud", phone.state.folder?.name)
    phone.store.keepOffset(1, "a", 3)
    delay(5.seconds)
    assertContains(inCloud(phone), "1/a")
    phone.sync.stopFolder().join()
    assertEquals(SyncState(), phone.state)
    assertEquals(SyncState(), phone.relaunched().state)
  }

  @Test
  fun stoppingKeepsWhatNoOtherDeviceHas() = runTest {
    Device(this, "Mac").inFolder()
    val phone = Device(this).inFolder()
    phone.store.keepOffset(1, "a", 3)
    phone.sync.stopFolder().join()
    settle()
    assertContains(phone.said.last(), "stay until the other devices sync its last changes")
    assertContains(inCloud(phone), "1/a")
  }

  @Test
  fun anotherFolderIsAFirstMerge() = runTest {
    val phone = Device(this).inFolder()
    phone.store.keepOffset(1, "a", 3)
    phone.sync.now().join()
    phone.inFolder("Other")
    assertEquals(listOf("Sync is on", "Sync is on"), phone.said)
    assertEquals("The Other", phone.state.folder?.name)
    assertTrue(cloud.open("Other").files.values.any { "1/a" in it })
    assertContains(inCloud(phone), "1/a", message = "the last one keeps what it had")
    assertEquals(listOf("Cloud"), cloud.closed)
  }

  @Test
  fun aFolderThatCantBeKeptChangesNothing() = runTest {
    val phone = Device(this).inFolder().inFolder("Locked")
    assertEquals("Couldn't use that folder. Choose another one.", phone.said.last())
    assertEquals("The Cloud", phone.state.folder?.name)
    assertEquals(emptyList(), cloud.closed)
  }

  @Test
  fun forgettingADeviceTakesItOffBoth() = runTest {
    val mac = Device(this, "Mac").inFolder().connected()
    mac.store.keepOffset(1, "a", 3)
    mac.sync.now().join()
    val phone = Device(this).inFolder().connected()
    phone.sync.forget(phone.state.devices.single { it.title == "Mac" }).join()
    settle()
    assertEquals("Forgot Mac", phone.said.last())
    assertEquals("", inCloud(mac))
    assertEquals("", file(mac))
    assertEquals(listOf("Phone"), phone.state.devices.map { it.title })
  }

  @Test
  fun aLostSignInKeepsTheDevicesOfTheGist() = runTest {
    Device(this, "PC").connected()
    val phone = Device(this).connected()
    phone.tokens.token = null
    val again = phone.relaunched().inFolder()
    assertEquals(setOf("Phone", "PC"), again.state.devices.map { it.title }.toSet())
    again.sync.forget(again.state.devices.single { it.title == "PC" }).join()
    settle()
    assertContains(again.said.last(), "PC stays until")
    again.sync.stopFolder().join()
    assertContains(again.state.devices.map { it.title }, "PC")
  }

  @Test
  fun aDeviceOffOnlyOneIsntForgotten() = runTest {
    Device(this, "Mac").inFolder().connected()
    val phone = Device(this).inFolder().connected()
    shared.failures = 1
    phone.sync.forget(phone.state.devices.single { it.title == "Mac" }).join()
    settle()
    assertContains(phone.said.last(), "Mac stays until")
    assertEquals(2, phone.state.devices.size)
  }

  @Test
  fun aComputerNoticesAnotherDevicesFile() = runTest {
    val mac = Device(this, "Mac", kind = DeviceKind.Computer).inFolder()
    assertContains(mac.state.moments, "When a file in the folder changes")
    mac.sync.every(0)
    val phone = Device(this).inFolder()
    assertFalse("folder changes" in phone.state.moments)
    phone.sync.every(0)
    phone.store.keepOffset(1, "a", 3)
    phone.sync.now().join()
    delay(6.seconds)
    assertEquals(mapOf("a" to 3), mac.store.state.value.offsets(1))
    mac.store.keepOffset(2, "a", 3)
    delay(20.seconds)
    assertEquals(setOf("1"), phone.store.state.value.offsets.keys, "a phone waits for its next sync")
  }

  @Test
  fun computersOnOneFolderComeToRest() = runTest {
    val devices = listOf("Mac", "PC").map { Device(this, it, kind = DeviceKind.Computer).inFolder() }
    devices.forEach { it.sync.every(0) }
    devices[0].store.keepOffset(1, "a", 3)
    delay(1.minutes)
    assertEquals(mapOf("a" to 3), devices[1].store.state.value.offsets(1))
    val before = devices.map { it.state.folder?.lastSync }
    delay(1.days / 24)
    assertEquals(before, devices.map { it.state.folder?.lastSync })
    devices.forEach { it.sync.left() }
    settle()
    shared.asked.clear()
    delay(1.days / 24)
    assertEquals(emptyList(), shared.asked, "nor look while behind")
  }

  @Test
  fun theFirstSyncWithAFolderJoinsTheRepositoriesToo() = runTest {
    val repos = { names: String -> names.map { """{"baseUrl":"https://example.org/$it","name":"$it"}""" } }
    val mac = Device(this, "Mac").inFolder()
    mac.settings.patch("extensions", section("""{"repos":${repos("ab")}}"""))
    mac.sync.now().join()
    delay(1.days)
    val phone = Device(this)
    phone.settings.patch("extensions", section("""{"repos":${repos("b")}}"""))
    settle()
    phone.inFolder()
    assertEquals(section("""{"repos":${repos("ba")}}"""), phone.settings.section("extensions"))
  }

  private fun repos(names: String) =
    section("""{"repos":${names.map { """{"baseUrl":"https://example.org/$it","name":"$it"}""" }}}""")

  private fun Device.keepRepos(names: String) = settings.patch("extensions", repos(names))

  @Test
  fun aRemovedRepositoryStaysOutWhenTheSameFolderIsChosenAgain() = runTest {
    val phone = Device(this)
    phone.keepRepos("ab")
    phone.inFolder()
    delay(1.minutes)
    phone.keepRepos("a")
    settle()
    phone.inFolder()
    assertEquals(repos("a"), phone.settings.section("extensions"))
  }

  @Test
  fun aFolderThatCantBeWrittenJoinsOnlyOnce() = runTest {
    val mac = Device(this, "Mac")
    mac.keepRepos("ab")
    mac.inFolder()
    delay(1.days)
    shared.readOnly = true
    val phone = Device(this)
    phone.keepRepos("b")
    settle()
    phone.inFolder()
    assertEquals("The folder can't be written to", phone.state.folder?.problem)
    assertEquals(repos("ba"), phone.settings.section("extensions"))
    phone.keepRepos("b")
    settle()
    phone.sync.now().join()
    assertEquals(repos("b"), phone.settings.section("extensions"))
    val again = phone.relaunched()
    again.sync.now().join()
    assertEquals(repos("b"), again.settings.section("extensions"))
  }

  @Test
  fun aFirstMergeCutShortIsStillTheFirstAfterARelaunch() = runTest {
    val mac = Device(this, "Mac")
    mac.keepRepos("ab")
    mac.inFolder("Other")
    delay(1.days)
    val phone = Device(this)
    phone.keepRepos("bc")
    phone.inFolder()
    cloud.open("Other").failures = 1
    phone.inFolder("Other")
    assertNull(phone.state.folder?.lastSync)
    phone.relaunched().sync.now().join()
    assertEquals(repos("bca"), phone.settings.section("extensions"))
  }

  @Test
  fun aFirstMergeWithAnotherGistCutShortIsStillTheFirst() = runTest {
    val phone = Device(this)
    phone.keepRepos("bc")
    phone.connected()
    delay(1.minutes)
    web.gists.clear()
    web.gist("other", "anipoex-manifest.json" to "{}")
    val mac = Device(this, "Mac")
    mac.keepRepos("ab")
    mac.connected()
    web.answer = { if (phone.state.connecting == null) HttpAnswer(500, emptyMap(), "") else null }
    phone.connected()
    assertNull(phone.state.lastSync)
    web.answer = { null }
    phone.relaunched().sync.now().join()
    assertEquals(repos("abc"), phone.settings.section("extensions"))
  }

  @Test
  fun aFolderThatFailedIsTriedAgainEachMinute() = runTest {
    val phone = Device(this).inFolder()
    phone.sync.every(0)
    shared.failures = 1
    phone.sync.now().join()
    assertNotNull(phone.state.folder?.problem)
    delay(1.minutes + 1.seconds)
    assertNull(phone.state.folder?.problem)
    shared.asked.clear()
    delay(5.minutes)
    assertEquals(emptyList(), shared.asked)
  }

  @Test
  fun onlyTheGistWaitsForAConnection() = runTest {
    val phone = Device(this).inFolder()
    assertFalse("connection" in phone.state.moments)
    phone.connected()
    assertContains(phone.state.moments, "When the connection comes back")
  }
}
