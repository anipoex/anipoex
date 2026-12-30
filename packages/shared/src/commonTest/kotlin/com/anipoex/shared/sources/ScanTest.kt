package com.anipoex.shared.sources

import com.anipoex.shared.extensions.languageName
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlin.time.measureTime
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.cancel
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withContext
import okio.FileSystem
import okio.ForwardingFileSystem
import okio.IOException
import okio.Path
import okio.SYSTEM

private const val DAY = 86_400_000L

class ScanTest : SourcesSetup() {
  private fun install(ids: String) {
    installed.value = ids.map { extension("$it") }
  }

  /** The manga's page is open and its sources known. */
  private suspend fun TestScope.opened(ids: String = "ab", chaptersMs: Int = 60_000): EngineSources {
    install(ids)
    val sources = open(chaptersTime = chaptersMs.milliseconds)
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    return sources
  }

  private val SourcesState.available
    get() = sources.joinToString("") { it.source.id }

  private val SourcesState.out
    get() = excluded.joinToString { "${it.source.id} ${it.reason} ${if (it.byHand) "you" else "auto"}" }

  /** Time for what shouldn't happen to happen. */
  private suspend fun settle() = withContext(Dispatchers.Default) { delay(60) }

  private fun file(name: String) =
    try {
      FileSystem.SYSTEM.read(folder / "$name.json") { readUtf8() }
    } catch (_: IOException) {
      ""
    }

  private fun asked(name: String) = asked.count { it == name }

  @Test
  fun aScanReadsEverySourceAndOrdersThem() = runTest {
    answers["chapters b"] = { chapters(5, 4, 3, 2, 1) }
    answers["search c"] = { found("Other") }
    val sources = opened("abc")
    sources.scan().join()
    val now = sources.wait { it.excluded.isNotEmpty() && it.chosen != null }
    assertEquals("ba", now.available)
    assertEquals("c NoMatch auto", now.out)
    assertEquals(listOf("+5", "+3"), now.sources.map { it.status.label })
    assertNull(now.scan)
    assertFalse(now.busy)
  }

  @Test
  fun threeAreReadAtOnceAndASlowOneHoldsOnlyItsPlace() = runTest {
    val gates = "abcde".associate { "$it" to CompletableDeferred<Unit>() }
    gates.forEach { (id, gate) -> answers["search $id"] = { gate.await(); found("One") } }
    val sources = opened("abcde")
    val scan = sources.scan()
    until { asked.size == 3 }
    settle()
    assertEquals(setOf("search a", "search b", "search c"), asked.toSet())
    assertEquals(ScanProgress(0, 5), sources.wait { it.busy }.scan)
    for (id in listOf("b", "c", "d", "e")) gates.getValue(id).complete(Unit)
    val slow = sources.wait { it.scan == ScanProgress(4, 5) }
    assertEquals(listOf("a"), slow.sources.filter { it.scanning }.map { it.source.id })
    assertEquals("scanning…", slow.sources.first { it.scanning }.status.label)
    gates.getValue("a").complete(Unit)
    scan.join()
  }

  @Test
  fun aSourceIsReadForOneMangaAtATime() = runTest {
    val gate = CompletableDeferred<Unit>()
    answers["search a"] = { gate.await(); found("One", "Two") }
    val sources = opened("a")
    val first = sources.scan()
    until { asked("search a") == 1 }
    opened.value = detail(2, "Two")
    sources.wait { !it.busy }
    val second = sources.scan()
    settle()
    assertEquals(1, asked("search a"))
    gate.complete(Unit)
    first.join()
    second.join()
    assertEquals(2, asked("search a"))
    assertEquals("+3", sources.wait { it.sources.first().status.label != "scanning…" }.sources.first().status.label)
    opened.value = detail(1, "One")
    assertEquals("+3", sources.wait { it.sources.first().status.label == "+3" }.sources.first().status.label)
  }

  @Test
  fun aKeptPageSkipsTheSearchAndAFailedOneSearchesAgain() = runTest {
    val sources = opened("a")
    sources.scan().join()
    asked.clear()
    sources.rescan("a").join()
    assertEquals(listOf("chapters a"), asked - "challengedHosts")
    var moved = true
    answers["chapters a"] = { if (moved) { moved = false; error("404") } else chapters(4, 3, 2, 1) }
    asked.clear()
    sources.rescan("a").join()
    assertEquals(listOf("chapters a", "search a", "chapters a"), asked - "challengedHosts")
    sources.wait { it.sources.first().status.label == "+4" }
  }

  @Test
  fun aReadThatTimedOutIsNotSearchedAgain() = runTest {
    val sources = opened("a", chaptersMs = 50)
    sources.scan().join()
    asked.clear()
    answers["chapters a"] = { CompletableDeferred<String>().await() }
    sources.rescan("a").join()
    assertEquals(0, asked("search a"))
    assertEquals("Source timed out", sources.wait { it.sources.first().error != null }.sources.first().error)
  }

  /** Its own limit is shorter than ours, and all it leaves is what it says. */
  @Test
  fun aTimeoutOfTheEngineIsNotSearchedAgainEither() = runTest {
    val sources = opened("a")
    sources.scan().join()
    asked.clear()
    answers["chapters a"] = { error("Read timed out") }
    sources.rescan("a").join()
    assertEquals(0, asked("search a"))
  }

  @Test
  fun theChosenOneFollowsItsPageWhenItMoves() = runTest {
    val sources = opened("a")
    sources.choose("a")
    sources.shows(3, 2, 1)
    var reads = 0
    // Only the second read is of the new page.
    answers["chapters a"] = { if (++reads == 2) chapters(4, 3, 2, 1) else error("404") }
    answers["search a"] = { found("One").replace("/m/One", "/m/moved") }
    sources.rescan("a").join()
    sources.shows(4, 3, 2, 1)
    settle()
    assertEquals("+4", sources.state.value.sources.single().status.label)
    assertTrue("/m/moved" in stored().orEmpty())
  }

  @Test
  fun aScanThatFindsTheChosenOneEndsItsFailedSearch() = runTest {
    answers["search a"] = { error("503") }
    val sources = opened("a")
    sources.choose("a")
    sources.wait { it.notice?.title == "Couldn't search Source a" }
    answers -= "search a"
    sources.rescan("a").join()
    sources.shows(3, 2, 1)
    assertNull(sources.state.value.notice)
  }

  @Test
  fun oneLeftOutWhileItIsReadKeepsNoChapters() = runTest {
    val gate = CompletableDeferred<Unit>()
    answers["chapters a"] = { gate.await(); chapters(1) }
    val sources = opened("a")
    val scan = sources.rescan("a")
    until { asked("chapters a") == 1 }
    sources.exclude("a", Reason.Numbers).join()
    gate.complete(Unit)
    scan.join()
    assertFalse(FileSystem.SYSTEM.exists(folder / "chapters" / "1-a.json"))
  }

  @Test
  fun stoppingKeepsWhatWasKnown() = runTest {
    val sources = opened("a")
    sources.scan().join()
    val gate = CompletableDeferred<Unit>()
    answers["chapters a"] = { gate.await(); chapters(9) }
    val again = sources.rescan("a")
    sources.wait { it.busy }
    sources.stop("a")
    again.join()
    assertEquals("+3", sources.wait { !it.busy }.sources.first().status.label)
    gate.complete(Unit)
    settle()
    assertEquals("+3", sources.state.value.sources.first().status.label, "a late answer doesn't count")
  }

  @Test
  fun aStoppedSourceStillWaitingIsNeverRead() = runTest {
    val gate = CompletableDeferred<Unit>()
    for (id in "abc") answers["search $id"] = { gate.await(); found("One") }
    val sources = opened("abcd")
    val scan = sources.scan()
    until { asked.size == 3 }
    sources.stop("d")
    assertEquals(ScanProgress(1, 4), sources.wait { it.scan?.done == 1 }.scan)
    gate.complete(Unit)
    scan.join()
    assertEquals(0, asked("search d"))
    assertEquals("not scanned", sources.state.value.sources.first { it.source.id == "d" }.status.label)
  }

  @Test
  fun closingThePageDoesNotStopTheScan() = runTest {
    val gate = CompletableDeferred<Unit>()
    answers["search a"] = { gate.await(); found("One") }
    val sources = opened("a")
    val scan = sources.scan()
    until { asked.isNotEmpty() }
    opened.value = null
    sources.wait { it.sources.isEmpty() }
    gate.complete(Unit)
    scan.join()
    opened.value = detail(1, "One")
    assertEquals("a", sources.shows(3, 2, 1).chosen?.id)
  }

  @Test
  fun aSecondScanWaitsForTheFirst() = runTest {
    val gate = CompletableDeferred<Unit>()
    answers["search a"] = { gate.await(); found("One") }
    val sources = opened()
    val scan = sources.scan()
    sources.wait { it.scan?.done == 1 }
    sources.scan().join()
    sources.rescan("a").join()
    gate.complete(Unit)
    scan.join()
    assertEquals(listOf(1, 1), listOf(asked("search a"), asked("search b")))
  }

  /** Without a connection every source fails, and none of them is at fault. */
  @Test
  fun offlineNoSourceIsBlamed() = runTest {
    online = false
    for (id in "abcd") answers["search $id"] = { error("Unable to resolve host") }
    val sources = opened("abcd")
    repeat(2) { sources.scan().join() }
    val now = sources.wait { !it.busy }
    assertEquals(setOf("not scanned"), now.sources.map { it.status.label }.toSet())
    assertEquals("", now.out)
    until { said.size == 2 }
    assertEquals(listOf("You're offline", "You're offline"), said, "once per scan")
  }

  @Test
  fun aSourceThatFailsTwiceIsLeftOutUntilRetried() = runTest {
    answers["search b"] = { error("HTTP 403") }
    val sources = opened()
    sources.scan().join()
    assertEquals("", sources.wait { !it.busy }.out)
    sources.scan().join()
    assertEquals("b Error auto", sources.wait { it.excluded.isNotEmpty() && !it.busy }.out)
    assertEquals("HTTP 403", sources.state.value.excluded.single().error)
    asked.clear()
    sources.scan().join()
    assertEquals(0, asked("search b"), "one left out isn't read")
    answers -= "search b"
    sources.retryExcluded().join()
    assertEquals("", sources.wait { it.sources.size == 2 && !it.busy }.out)
  }

  @Test
  fun oneLeftOutLongAgoIsLookedAtAgain() = runTest {
    answers["search b"] = { found("Other") }
    val sources = opened()
    sources.scan().join()
    sources.wait { it.excluded.isNotEmpty() }
    now += 7 * DAY
    answers -= "search b"
    sources.scan().join()
    assertEquals("ab", sources.wait { it.excluded.isEmpty() && !it.busy }.available)
  }

  @Test
  fun leavingOutTheChosenOneUnchoosesIt() = runTest {
    val sources = opened()
    sources.choose("a")
    sources.shows(3, 2, 1)
    sources.exclude("a", Reason.Numbers).join()
    val now = sources.wait { it.chosen == null }
    assertEquals("a Numbers you", now.out)
    assertEquals("b", now.available)
    assertEquals("{}", stored())
  }

  /** Not a deselection: the next scan may choose again. */
  @Test
  fun oneAScanLeavesOutIsNoLongerChosen() = runTest {
    settings.setAutoPick(false)
    val sources = opened()
    sources.choose("a")
    sources.shows(3, 2, 1)
    answers["chapters a"] = { error("HTTP 404") }
    answers["search a"] = { found("Other") }
    sources.scan().join()
    assertEquals("a NoMatch auto", sources.wait { it.chosen == null && !it.busy }.out)
    assertEquals("{}", stored())
  }

  @Test
  fun includingReadsItAndKeepsItFromBeingLeftOutAgain() = runTest {
    answers["search b"] = { found("Other") }
    val sources = opened()
    sources.scan().join()
    sources.wait { it.excluded.isNotEmpty() }
    sources.include("b").join()
    val now = sources.wait { it.excluded.isEmpty() && !it.busy }
    assertEquals("no match", now.sources.first { it.source.id == "b" }.status.label)
    assertEquals(2, asked("search b"))
  }

  @Test
  fun oneTakenBackInIsSearchedAgain() = runTest {
    val sources = opened("a")
    sources.scan().join()
    sources.exclude("a", Reason.Numbers).join()
    sources.include("a").join()
    assertEquals(2, asked("search a"))
  }

  @Test
  fun resettingForgetsWhatWasDecidedByHand() = runTest {
    val sources = opened()
    sources.exclude("a", Reason.Other).join()
    sources.exclude("b", Reason.Other).join()
    assertEquals("a Other you, b Other you", sources.wait { it.excluded.size == 2 }.out)
    sources.resetExcluded().join()
    assertEquals("ab", sources.wait { it.excluded.isEmpty() && !it.busy }.available)
  }

  @Test
  fun whatWasLeftOutStaysAfterARestart() = runTest {
    opened().exclude("a", Reason.Other).join()
    until { listOf("exclusions", "pins").all { FileSystem.SYSTEM.exists(folder / "source-$it.json") } }
    assertEquals("a Other you", open().wait { it.excluded.isNotEmpty() }.out)
  }

  @Test
  fun leftOutOnesGoByReasonThenName() = runTest {
    val sources = opened("abcde")
    sources.exclude("a", Reason.Other).join()
    sources.exclude("b", Reason.Numbers).join()
    sources.exclude("c", Reason.Error).join()
    sources.exclude("d", Reason.NoMatch).join()
    sources.exclude("e", Reason.Behind).join()
    assertEquals("edcab", sources.wait { it.excluded.size == 5 }.excluded.joinToString("") { it.source.id })
  }

  @Test
  fun theBestIsPickedAndUndoneOnlyWhileItIsThatPick() = runTest {
    answers["chapters b"] = { chapters(5, 4, 3, 2, 1) }
    val sources = opened()
    val picks = mutableListOf<Said>()
    backgroundScope.async { sources.switched.collect(picks::add) }
    sources.scan().join()
    sources.shows(5, 4, 3, 2, 1)
    assertTrue("\"auto\":true" in stored()!!)
    until { picks.isNotEmpty() }
    assertEquals(Said("Now reading from Source b · +5", "Undo pick"), picks.single())
    sources.undo()
    sources.wait { it.chosen == null }
    assertEquals("{}", stored())

    sources.scan().join()
    sources.wait { it.chosen?.id == "b" }
    sources.choose("a")
    sources.undo()
    assertEquals("a", sources.shows(3, 2, 1).chosen?.id, "picked by hand since")
  }

  /** Marked, the other devices' pick by hand would win over it. */
  @Test
  fun aPickOverOneByHandCountsAsByHand() = runTest {
    answers["chapters b"] = { chapters(5, 4, 3, 2, 1) }
    val sources = opened()
    sources.choose("a")
    sources.shows(3, 2, 1)
    sources.scan().join()
    sources.shows(5, 4, 3, 2, 1)
    assertFalse("auto" in stored()!!)
  }

  @Test
  fun turnedOffNothingIsPicked() = runTest {
    settings.setAutoPick(false)
    val sources = opened()
    sources.scan().join()
    assertNull(sources.wait { !it.busy && it.sources.all { row -> row.status.label == "+3" } }.chosen)
  }

  @Test
  fun openingAMangaPicksFromWhatIsKnown() = runTest {
    settings.setAutoPick(false)
    opened().scan().join()
    until { FileSystem.SYSTEM.exists(folder / "source-probes.json") && "\"b\"" in probesFile() }
    settings.setAutoPick(true)
    asked.clear()
    val later = open()
    assertEquals("a", later.shows(3, 2, 1).chosen?.id)
    assertEquals(emptyList(), asked)
    later.deselect()
    opened.value = detail(2, "Two")
    later.wait { it.sources.all { row -> row.status.label == "not scanned" } }
    opened.value = detail(1, "One")
    later.wait { it.sources.all { row -> row.status.label == "+3" } }
    settle()
    assertNull(later.state.value.chosen, "the user wants none")
  }

  private fun probesFile() = FileSystem.SYSTEM.read(folder / "source-probes.json") { readUtf8() }

  @Test
  fun newChaptersOfTheChosenSourceShowAtOnce() = runTest {
    val sources = opened()
    sources.choose("a")
    sources.shows(3, 2, 1)
    answers["chapters a"] = { chapters(4, 3, 2, 1) }
    sources.rescan("a").join()
    sources.shows(4, 3, 2, 1)
  }

  @Test
  fun aSiteThatAskedForACheckLosesTheTie() = runTest {
    answers["challengedHosts"] = { """["www.a.example.org"]""" }
    val sources = opened()
    sources.scan().join()
    val now = sources.wait { it.sources.any { row -> row.challenged } }
    assertEquals("ba", now.available)
    assertEquals("Source a, EN, Cloudflare check, 3 new, chapter 3, just now", now.sources.last().spoken)
    assertEquals("b", sources.wait { it.chosen != null }.chosen?.id)
    // Each table is written on its own.
    until { "\"a\"" in file("source-challenged") && "\"b\"" in file("source-probes") }
    assertEquals("ba", open().wait { it.sources.any { row -> row.challenged } }.available)
  }

  @Test
  fun aNumberFarFromTheOthersIsMarkedAndGoesAfterThem() = runTest {
    answers["chapters a"] = { chapters(300) }
    val sources = opened("abcd")
    answers["search d"] = { CompletableDeferred<String>().await() }
    val scan = sources.scan()
    val now = sources.wait { it.scan?.done == 3 }
    assertEquals("bcad", now.available)
    assertEquals(listOf("c.3", "c.3", "c.300?", null), now.sources.map { it.status.chapter })
    assertEquals(Tone.Warning, now.sources[2].status.tone)
    assertEquals("Source a, EN, 279 new, chapter 300, numbers in doubt, just now", now.sources[2].spoken)
    sources.stop("d")
    scan.join()
  }

  @Test
  fun searchingLooksInBothSections() = runTest {
    val sources = opened("abc")
    sources.exclude("c", Reason.Other).join()
    val found = sources.wait { it.excluded.isNotEmpty() }.find(" source C ")
    assertEquals("" to "c Other you", found.available to found.out)
  }

  /** One write each would rewrite every manga's for each source. */
  @Test
  fun manyResultsAreWrittenTogether() = runTest {
    var writes = 0
    val disk =
      object : ForwardingFileSystem(FileSystem.SYSTEM) {
        override fun atomicMove(source: Path, target: Path) {
          writes += 1
          super.atomicMove(source, target)
        }
      }
    val store = SourceStore(notes, Files(folder, disk), backgroundScope)
    val probe = Probe("a", "a", 1.0, 1, matched = true, errored = false, updatedAt = 1)
    repeat(50) {
      store.record(it, "a", probe)
      delay(20.milliseconds)
    }
    until { folder.div("source-probes.json").let { file -> FileSystem.SYSTEM.exists(file) && "\"49\"" in probesFile() } }
    assertTrue(writes <= 2, "$writes writes")
  }

  /** The file has every manga's, so a long scan would write it whole hundreds of times. */
  @Test
  fun aLongScanWritesSeldomAndAsItEnds() = runTest {
    val store = SourceStore(notes, Files(folder), backgroundScope)
    val probe = Probe("a", "a", 1.0, 1, matched = true, errored = false, updatedAt = 1)
    suspend fun written(manga: Int) {
      store.record(manga, "a", probe)
      until { FileSystem.SYSTEM.exists(folder / "source-probes.json") && "\"$manga\"" in probesFile() }
    }
    store.scans.value = mapOf(1 to Scan())
    written(1)
    written(2)
    val during = testScheduler.currentTime.milliseconds
    assertTrue(during >= 15.seconds, "$during")
    store.scans.value = emptyMap()
    written(3)
    val after = testScheduler.currentTime.milliseconds - during
    assertTrue(after <= 4.seconds, "$after")
  }

  /** Most sources lack most manga, so a first scan leaves one out every moment. */
  @Test
  fun aLongScanWritesWhatItLeavesOutSeldom() = runTest {
    val store = SourceStore(notes, Files(folder), backgroundScope)
    val none = Probe("a", "a", 0.0, 0, matched = false, errored = false, updatedAt = 1)
    suspend fun leftOut(manga: Int) = store.judge(manga) { it.judge("a", none, null, 0, null, 1) }
    store.scans.value = mapOf(1 to Scan())
    leftOut(1)
    until { "\"1\"" in file("source-exclusions") }
    leftOut(2)
    until { "\"2\"" in file("source-exclusions") }
    val during = testScheduler.currentTime.milliseconds
    assertTrue(during >= 15.seconds, "$during")
    assertFalse(FileSystem.SYSTEM.exists(folder / "source-pins.json"), "no pin changed")
  }

  /** On the real clock: the test's one skips ahead while a file is written. */
  @Test
  fun whatIsDecidedByHandDoesNotWaitForAScan() = runTest {
    val scope = CoroutineScope(Dispatchers.Default)
    val store = SourceStore(notes, Files(folder), scope)
    store.scans.value = mapOf(1 to Scan())
    val took = measureTime {
      for (id in listOf("a", "b", "c")) {
        store.judge(1) { it.decide(id, Reason.Other, 1) }
        until { "\"$id\"" in file("source-exclusions") && "\"$id\"" in file("source-pins") }
      }
    }
    scope.cancel()
    assertTrue(took < 5.seconds, "$took")
  }

  @Test
  fun whatIsDecidedByHandIsWrittenAtOnce() = runTest {
    val store = SourceStore(notes, Files(folder), backgroundScope)
    for (id in listOf("a", "b")) {
      store.judge(1) { it.decide(id, Reason.Other, 1) }
      until { "\"$id\"" in file("source-exclusions") }
    }
    assertTrue(testScheduler.currentTime < 2000)
  }

  /** Another program can hold it for a moment. */
  @Test
  fun aTableThatCantBeReadIsNotWrittenOver() = runTest {
    val name = "source-exclusions.json"
    FileSystem.SYSTEM.createDirectories(folder)
    FileSystem.SYSTEM.write(folder / name) { writeUtf8("kept") }
    val disk =
      object : ForwardingFileSystem(FileSystem.SYSTEM) {
        override fun source(file: Path) = if (file.name == name) throw IOException("In use") else super.source(file)
      }
    val store = SourceStore(notes, Files(folder, disk), backgroundScope)
    store.judge(1) { it.decide("a", Reason.Other, 1) }
    until { FileSystem.SYSTEM.exists(folder / "source-pins.json") }
    settle()
    assertEquals("kept", file("source-exclusions"))
  }

  @Test
  fun languagesGoInTheUsersOrder() = runTest {
    fun codes() = settings.state.value.languages.map { it.code }
    installed.value =
      listOf("fr", "es", "en").map { lang ->
        extension(lang).run { copy(sources = sources.map { it.copy(lang = lang) }) }
      }
    assertEquals(listOf("en", "es", "fr"), settings.state.first { it.languages.size == 3 }.languages.map { it.code })
    assertEquals(languageName("es"), settings.state.value.languages[1].name)
    settings.move("fr", 0)
    assertEquals(listOf("fr", "en", "es"), codes())
    settings.setAutoPick(false)
    assertEquals("""{"autoPick":false,"languages":["fr","en","es"],"slowSkip":60}""", notes.read("sources"))
    val again = SourceSettings(notes, installed, CoroutineScope(Dispatchers.Unconfined), "en").state.value
    assertEquals(listOf("fr", "en", "es") to false, again.languages.map { it.code } to again.autoPick)

    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.scan().join()
    val now = sources.wait { !it.busy && it.sources.first().status.label == "+3" }
    assertEquals(listOf("fr", "en", "es"), now.sources.map { it.source.lang })
  }
}
