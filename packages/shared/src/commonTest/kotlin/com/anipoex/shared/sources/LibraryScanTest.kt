package com.anipoex.shared.sources

import com.anipoex.shared.Settings
import com.anipoex.shared.detail.TitleRow
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withContext

private const val MINUTE = 60_000L
private const val DAY = 24 * 60 * MINUTE

class LibraryScanTest : SourcesSetup() {
  private var reading = listOf(1, 2, 3)
  private var slowAfter: Duration? = null
  private var signedIn = true
  private val ended = mutableListOf<Said>()
  private lateinit var sources: EngineSources
  private val tellings = mutableListOf<Triple<Map<Int, Int>, List<Int>, String?>>()
  private var begun = 0
  override val told: ScanNews =
    object : ScanNews {
      override fun begins() {
        begun++
      }

      override suspend fun tell(grown: Map<Int, Int>, scanned: List<Int>, text: String?) {
        tellings += Triple(grown, scanned.sorted(), text)
      }
    }

  /** Every source has every manga, called M1, M2… */
  private fun TestScope.scanOf(ids: String): EngineLibraryScan {
    installed.value = ids.map { extension("$it") }
    for (id in ids) answers["search $id"] = { found(*Array(9) { "M${it + 1}" }) }
    now = 30 * DAY
    sources = open()
    fun titles(manga: Int) = if (signedIn) listOf(TitleRow("Romaji", "M$manga")) else emptyList()
    val scan = EngineLibraryScan(sources, { reading }, ::titles, { slowAfter }, backgroundScope, told) { now }
    backgroundScope.async { scan.said.collect(ended::add) }
    backgroundScope.async { scan.problems.collect(said::add) }
    // What is said before anybody listens is lost.
    testScheduler.runCurrent()
    return scan
  }

  private suspend fun LibraryScan.run(everything: Boolean = false, manga: Set<Int>? = null): String {
    val before = ended.size
    start(everything, manga)
    until { ended.size > before }
    state.first { it == null }
    return ended.last().text
  }

  /** Time for what shouldn't happen to happen. */
  private suspend fun settle(time: Duration = 60.milliseconds) = withContext(Dispatchers.Default) { delay(time) }

  private fun probe(manga: Int, source: String) = kept.state.value.probes(manga)[source]

  @Test
  fun neverScannedMangaGoFirstThenTheStalest() = runTest {
    val scan = scanOf("a")
    scan.run(manga = setOf(2))
    now += 2 * 60 * MINUTE
    scan.run(manga = setOf(1))
    now += 2 * 60 * MINUTE
    asked.clear()
    pages.clear()
    assertEquals("3 with new chapters · 1 source picked", scan.run())
    assertEquals(listOf("/m/M3", "/m/M2", "/m/M1"), pages)
  }

  @Test
  fun theNextMangaStartsWhenTheLastHasTwoSourcesLeft() = runTest {
    val gates = "abcd".associate { "$it" to CompletableDeferred<Unit>() }
    reading = listOf(1, 2)
    val scan = scanOf("abcd")
    for ((id, gate) in gates) answers["search $id"] = { gate.await(); found("M1", "M2") }
    scan.start()
    until { queries.size == 3 }
    gates.getValue("a").complete(Unit)
    until { "d M1" in queries }
    settle()
    assertTrue(queries.none { it.endsWith("M2") }, "$queries")
    gates.getValue("b").complete(Unit)
    until { "a M2" in queries && "b M2" in queries }
    assertEquals(ScanProgress(0, 2), scan.state.value)
    gates.values.forEach { it.complete(Unit) }
    until { ended.size == 1 }
  }

  @Test
  fun atMostFourMangaAreReadAtOnce() = runTest {
    val gate = CompletableDeferred<Unit>()
    reading = (1..6).toList()
    // Two sources, so that every manga is in its last two from the start.
    val scan = scanOf("ab")
    for (id in "ab") answers["chapters $id"] = { gate.await(); chapters(1) }
    scan.start()
    until { kept.scans.value.size == 4 }
    settle()
    assertEquals(4, kept.scans.value.size)
    gate.complete(Unit)
    until { ended.size == 1 }
    assertEquals(12, pages.size)
  }

  @Test
  fun whatWasReadWithinTheHourOrHadNoMatchThisWeekIsSkipped() = runTest {
    reading = listOf(1)
    val scan = scanOf("abc")
    answers["search b"] = { found("Other") }
    answers["search c"] = { error("HTTP 500") }
    // By hand, so that no scan leaves it out.
    kept.judge(1) { it.decide("b", null, now) }
    scan.run()
    assertEquals("1 with new chapters · 1 checked recently", scan.run())
    asked.clear()
    now += 61 * MINUTE
    scan.run()
    assertEquals(setOf("chapters a", "search c"), (asked - "challengedHosts").toSet())
    asked.clear()
    now += 7 * DAY
    scan.run()
    assertTrue("search b" in asked)
  }

  @Test
  fun rescanEverythingSkipsNothing() = runTest {
    reading = listOf(1)
    val scan = scanOf("ab")
    scan.run()
    asked.clear()
    scan.run(everything = true)
    assertEquals(setOf("chapters a", "chapters b"), (asked - "challengedHosts").toSet())
  }

  @Test
  fun aSlowSourceLeavesTheRunAndKeepsItsLastProbe() = runTest {
    reading = listOf(1, 2, 3)
    val scan = scanOf("ab")
    scan.run()
    val last = probe(1, "b")
    now += 61 * MINUTE
    slowAfter = 500.milliseconds
    answers["chapters b"] = { CompletableDeferred<String>().await() }
    asked.clear()
    assertEquals("3 with new chapters · Skipped slow: Source b", scan.run())
    assertEquals(1, asked.count { it == "chapters b" })
    assertEquals(last, probe(1, "b"))
    assertEquals(now, probe(3, "a")?.updatedAt)
  }

  /** The user asked for that one alone, whatever the source takes. */
  @Test
  fun aSourceTooSlowForTheRunIsStillReadForACard() = runTest {
    reading = listOf(1)
    slowAfter = 150.milliseconds
    val scan = scanOf("a")
    val gate = CompletableDeferred<Unit>()
    answers["chapters a"] = { gate.await(); chapters(1) }
    scan.start()
    until { pages.size == 1 }
    scan.scan(2)
    until { ended.size == 1 }
    assertEquals("No new chapters · Skipped slow: Source a", ended.single().text)
    gate.complete(Unit)
    until { ended.size == 2 }
    assertEquals("Now reading from Source a · +1", ended.last().text)
  }

  /** Without titles nothing is asked, which isn't the same as finding nothing. */
  @Test
  fun signingOutMidwayJudgesNoSource() = runTest {
    val gate = CompletableDeferred<Unit>()
    val scan = scanOf("abc")
    for (id in "abc") answers["search $id"] = { gate.await(); found("M1", "M2", "M3") }
    scan.start()
    until { queries.size == 3 }
    signedIn = false
    gate.complete(Unit)
    until { ended.size == 1 }
    assertEquals("1 with new chapters · 1 source picked", ended.single().text)
    scan.scan(2)
    settle()
    assertNull(probe(2, "a"))
    assertNull(probe(3, "a"))
    assertTrue(kept.state.value.excluded.isEmpty())
  }

  @Test
  fun theWaitForAnotherMangaDoesNotCountAsSlow() = runTest {
    reading = listOf(1, 2, 3)
    slowAfter = 400.milliseconds
    val scan = scanOf("a")
    answers["chapters a"] = { settle(200.milliseconds); chapters(1) }
    assertEquals("3 with new chapters · 3 sources picked", scan.run())
  }

  @Test
  fun aSuspendedAppDoesNotMakeASourceSlow() = runTest {
    reading = listOf(1)
    slowAfter = 150.milliseconds
    val scan = scanOf("a")
    val gate = CompletableDeferred<Unit>()
    answers["search a"] = { gate.await(); found("M1") }
    scan.start()
    until { queries.isNotEmpty() }
    now += 10 * MINUTE
    settle(220.milliseconds)
    gate.complete(Unit)
    until { ended.size == 1 }
    assertEquals("1 with new chapters · 1 source picked", ended.last().text)
  }

  @Test
  fun aPickCanBeUndoneUnlessTheUserChoseSince() = runTest {
    reading = listOf(1, 2)
    val scan = scanOf("ab")
    answers["chapters b"] = { chapters(5, 4, 3, 2, 1) }
    assertEquals("2 with new chapters · 2 sources picked", scan.run())
    assertEquals("Undo picks", ended.last().undo)
    opened.value = detail(2, "M2")
    sources.wait { it.chosen?.id == "b" }
    sources.choose("a")
    scan.undo()
    assertEquals("a", kept.state.value.match(2)?.sourceId)
    assertNull(kept.state.value.match(1))
  }

  @Test
  fun aRunWithoutPicksHasNothingToUndo() = runTest {
    val scan = scanOf("a")
    settings.setAutoPick(false)
    assertEquals("3 with new chapters", scan.run())
    assertNull(ended.last().undo)
  }

  @Test
  fun stoppingKeepsWhatLanded() = runTest {
    val scan = scanOf("abcd")
    val gate = CompletableDeferred<Unit>()
    for (id in "bcd") answers["search $id"] = { gate.await(); found("M1") }
    scan.start()
    until { "d M1" in queries }
    scan.stop()
    until { ended.size == 1 }
    assertEquals("Stopped at 1 of 3 · 1 with new chapters · 1 source picked", ended.last().text)
    assertNull(scan.state.first { it == null })
    assertTrue(queries.none { it.endsWith("M2") })
    gate.complete(Unit)
  }

  @Test
  fun withoutAConnectionTheRunStopsAndSaysItOnce() = runTest {
    reading = (1..5).toList()
    val scan = scanOf("ab")
    online = false
    for (id in "ab") answers["search $id"] = { error("no network") }
    scan.start()
    until { said.isNotEmpty() }
    state(scan)
    settle()
    assertEquals(listOf("You're offline"), said.toList())
    assertNull(probe(1, "a"))
  }

  private suspend fun state(scan: LibraryScan) = scan.state.first { it == null }

  @Test
  fun aSecondScanIsRefusedWhileOneRuns() = runTest {
    val gate = CompletableDeferred<Unit>()
    val scan = scanOf("a")
    answers["search a"] = { gate.await(); found("M1", "M2", "M3") }
    scan.start()
    scan.start(manga = setOf(2))
    until { said.isNotEmpty() }
    assertEquals(listOf("A scan is already running"), said.toList())
    gate.complete(Unit)
    until { ended.size == 1 }
  }

  @Test
  fun nothingToScanIsSaid() = runTest {
    val scan = scanOf("")
    scan.start()
    until { said.size == 1 }
    installed.value = listOf(extension("a"))
    reading = emptyList()
    state(scan)
    scan.start()
    until { said.size == 2 }
    assertEquals(listOf("No sources installed", "No manga in Reading"), said.toList())
  }

  @Test
  fun aCardScansOnlyItsManga() = runTest {
    val scan = scanOf("ab")
    scan.scan(2)
    until { ended.size == 1 }
    assertEquals(Said("Now reading from Source a · +3", "Undo pick"), ended.single())
    assertTrue(queries.all { it.endsWith("M2") })
    scan.scan(2)
    until { said.isNotEmpty() }
    assertEquals(listOf("Checked recently"), said.toList())
    scan.undo()
    assertNull(kept.state.value.match(2))
    asked.clear()
    scan.scan(2, everything = true)
    until { asked.count { it.startsWith("chapters") } == 2 }
  }

  /** Four manga wait for the only source until [gate]. */
  private fun TestScope.held(gate: CompletableDeferred<Unit>, manga: IntRange): EngineLibraryScan {
    reading = manga.toList()
    val scan = scanOf("a")
    answers["chapters a"] = { gate.await(); chapters(1) }
    return scan
  }

  private fun EngineLibraryScan.queued() = run.value?.queue.orEmpty().filterNot { it.running }

  private suspend fun EngineLibraryScan.untilQueued(count: Int) = until { run.value != null && queued().size == count }

  @Test
  fun theQueueSaysWhatRunsAndWhatWaits() = runTest {
    val gate = CompletableDeferred<Unit>()
    val scan = held(gate, 1..6)
    scan.start()
    scan.untilQueued(2)
    assertEquals(listOf(5, 6), scan.queued().map { it.manga })
    assertEquals(now, scan.run.value?.startedAt)
    gate.complete(Unit)
    until { ended.size == 1 }
    scan.state.first { it == null }
    assertNull(scan.run.value)
  }

  @Test
  fun aQueuedMangaCanGoNextOrLeave() = runTest {
    val gate = CompletableDeferred<Unit>()
    val scan = held(gate, 1..7)
    scan.start()
    scan.untilQueued(3)
    val (five, six, seven) = scan.queued()
    scan.scanNext(seven.id)
    scan.removeFromQueue(five.id)
    assertEquals(listOf(seven, six), scan.queued())
    assertEquals(ScanProgress(0, 6), scan.state.value)
    val running = scan.run.value!!.queue.first { it.running }
    scan.scanNext(running.id)
    scan.removeFromQueue(running.id)
    assertEquals(listOf(seven, six), scan.queued())
    assertEquals(ScanProgress(0, 6), scan.state.value)
    gate.complete(Unit)
    until { ended.size == 1 }
    assertEquals("6 with new chapters · 6 sources picked", ended.single().text)
    assertTrue("/m/M5" !in pages)
    assertTrue(pages.indexOf("/m/M7") < pages.indexOf("/m/M6"))
  }

  @Test
  fun clearingTheQueueLeavesTheRunningOnes() = runTest {
    val gate = CompletableDeferred<Unit>()
    val scan = held(gate, 1..6)
    scan.start()
    scan.untilQueued(2)
    scan.clearQueue()
    gate.complete(Unit)
    until { ended.size == 1 }
    assertEquals("4 with new chapters · 4 sources picked", ended.single().text)
  }

  @Test
  fun aSlowSourceIsReadAgainForTheMangaItMissed() = runTest {
    reading = (1..6).toList()
    slowAfter = 600.milliseconds
    val scan = scanOf("ab")
    val slow = CompletableDeferred<Unit>()
    var first = true
    answers["chapters b"] = { if (first) { first = false; slow.await() }; chapters(2, 1) }
    // Keeps the run going past the time limit of the slow one.
    answers["chapters a"] = { settle(300.milliseconds); chapters(1) }
    scan.start()
    until { scan.run.value?.skipped?.get("b")?.manga.orEmpty().size >= 3 }
    assertEquals("Source b", scan.run.value?.skipped?.get("b")?.name)
    slow.complete(Unit)
    scan.retrySkipped("b")
    assertEquals(emptyMap(), scan.run.value?.skipped)
    val again = scan.queued().filter { it.only == setOf("b") }
    assertTrue(again.isNotEmpty())
    assertEquals(again, scan.queued().takeLast(again.size))
    scan.retrySkipped("b")
    assertEquals(again, scan.queued().filter { it.only != null })
    until { ended.size == 1 }
    assertEquals("6 with new chapters", ended.single().text.substringBefore(" · "))
    assertTrue("Skipped slow" !in ended.single().text)
    for (manga in 1..6) assertEquals(true, probe(manga, "b")?.matched, "$manga")
  }

  @Test
  fun whatIsAskedForAgainJoinsTheQueueOnce() {
    var id = 10
    val run =
      ReadingRun(
        startedAt = 0,
        queue = listOf(QueuedManga(1, 1, running = true), QueuedManga(2, 2), QueuedManga(3, 3, setOf("a"))),
        skipped = listOf("b", "c", "d").associateWith { Skipped(it, setOf(1, 2, 3, 4)) },
      )
    val again = run.again(setOf("b", "c")) { id++ }
    assertEquals(
      listOf(
        QueuedManga(1, 1, running = true),
        // It waits for every source already.
        QueuedManga(2, 2),
        QueuedManga(3, 3, setOf("a", "b", "c")),
        QueuedManga(10, 1, setOf("b", "c")),
        QueuedManga(11, 4, setOf("b", "c")),
      ),
      again.queue,
    )
    assertEquals(setOf("d"), again.skipped.keys)
  }

  /** Asked for with nothing left in the queue, by a source as slow as before and better than the one chosen. */
  @Test
  fun aRetryStillRunsAtTheEndWithNoTimeLimit() = runTest {
    reading = listOf(1)
    slowAfter = 150.milliseconds
    val scan = scanOf("ab")
    val slow = CompletableDeferred<Unit>()
    answers["chapters b"] = { slow.await(); settle(300.milliseconds); chapters(5, 4, 3, 2, 1) }
    backgroundScope.async { scan.run.first { it?.skipped?.containsKey("b") == true }; scan.retrySkipped() }
    scan.start()
    until { scan.run.value?.queue.orEmpty().any { it.only != null } || ended.isNotEmpty() }
    slow.complete(Unit)
    until { ended.isNotEmpty() }
    assertEquals("1 with new chapters · 2 sources picked", ended.single().text)
    assertEquals("b", kept.state.value.match(1)?.sourceId)
    scan.undo()
    assertNull(kept.state.value.match(1))
  }

  @Test
  fun marksSayHowEachSourceEnded() = runTest {
    reading = listOf(1)
    slowAfter = 300.milliseconds
    val scan = scanOf("abcd")
    answers["search b"] = { found("Other") }
    answers["search c"] = { error("HTTP 500") }
    answers["search d"] = { CompletableDeferred<String>().await() }
    // The last mark goes with the scan: looking now and then would miss it.
    val seen = mutableListOf<Map<String, SourceMark>>()
    backgroundScope.launch(Dispatchers.Unconfined) { kept.scans.collect { now -> now[1]?.let { seen += it.marks } } }
    scan.start()
    until { ended.size == 1 }
    val marks = seen.last()
    assertEquals(SourceMark("Source a", SourceStep.Found, 3), marks["a"])
    assertEquals(listOf(SourceStep.NoMatch, SourceStep.Error, SourceStep.Skipped), "bcd".map { marks["$it"]?.step })
    assertNull(kept.scans.value[1])
  }

  @Test
  fun aStoppedSourceSaysSo() = runTest {
    val gate = CompletableDeferred<Unit>()
    reading = listOf(1)
    val scan = scanOf("abcd")
    for (id in "abcd") answers["search $id"] = { gate.await(); found("M1") }
    scan.start()
    until { queries.size == 3 }
    val marks = kept.scans.value.getValue(1).marks
    assertEquals(SourceStep.Scanning, marks["a"]?.step)
    assertEquals(SourceStep.Waiting, marks["d"]?.step)
    sources.stop(1, "a")
    until { kept.scans.value[1]?.marks?.get("a")?.step == SourceStep.Stopped }
    gate.complete(Unit)
    until { ended.size == 1 }
  }

  @Test
  fun aSlowSourceIsOneOfAMinuteUntilTheUserSaysOtherwise() {
    assertEquals(60, settings.state.value.slowSkip)
    settings.setSlowSkip(0)
    val again = SourceSettings(Settings(notes), installed, CoroutineScope(Dispatchers.Unconfined), "en").state.value
    assertEquals(0, again.slowSkip)
    assertEquals(listOf("Off", "30 s", "1 min", "2 min"), slowSkips.map(::slowSkipLabel))
  }

  @Test
  fun aRunTellsOnceWhereTheNewsOfEachMangaStarts() = runTest {
    val scan = scanOf("a")
    val first = scan.run()
    assertEquals(Triple(emptyMap<Int, Int>(), listOf(1, 2, 3), first), tellings.single() as Any)
    assertEquals(1, begun)
    answers["chapters a"] = { chapters(5, 4, 3, 2, 1) }
    val second = scan.run(everything = true)
    assertEquals(Triple(mapOf(1 to 3, 2 to 3, 3 to 3), listOf(1, 2, 3), second), tellings.last() as Any)
  }

  @Test
  fun aMangasOwnScanTellsWithoutAnEndingAndOneSourcesNothing() = runTest {
    val scan = scanOf("a")
    scan.scan(2)
    until { tellings.isNotEmpty() }
    assertEquals(Triple(emptyMap<Int, Int>(), listOf(2), null), tellings.single() as Any)
    opened.value = detail(2, "M2")
    sources.wait { it.sources.isNotEmpty() }
    sources.rescan("a").join()
    sources.scan().join()
    until { tellings.size == 2 }
    settle()
    assertEquals(2 to 2, tellings.size to begun)
  }
}
