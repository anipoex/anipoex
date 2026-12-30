package com.anipoex.shared.sources

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import okio.FileSystem
import okio.IOException

class ManualMatchTest : SourcesSetup() {
  private fun table() =
    try {
      FileSystem.SYSTEM.read(folder / "source-manual-matches.json") { readUtf8() }
    } catch (_: IOException) {
      ""
    }

  private val files by lazy { Files(folder) }

  private fun manual(source: String) = kept.state.value.manual(1)[source]

  private fun probe(source: String) = kept.state.value.probes(1)[source]

  /** Neither source finds "One"; both list "Uno" to who searches for it. */
  private suspend fun TestScope.opened(ids: String = "ab"): EngineSources {
    installed.value = ids.map { extension("$it") }
    ids.forEach { answers["search $it"] = { found("Uno", "Other") } }
    opened.value = detail(1, "One")
    return open().also { it.wait { now -> now.sources.isNotEmpty() } }
  }

  /** The user searches [source] and takes "Uno". */
  private suspend fun EngineSources.take(source: String) {
    searchTitles(listOf(source))
    wait { it.rail(source)?.loading == false }
    match(source, "/m/Uno").join()
  }

  @Test
  fun theChosenPageIsReadWithoutSearching() = runTest {
    val sources = opened()
    sources.take("a")
    assertEquals(listOf("/m/Uno"), pages)
    assertEquals(true, probe("a")?.matched)
    // Its search ends, and a scan reads the same page.
    assertNull(sources.wait { it.title == null }.rail("a"))
    queries.clear()
    sources.rescan("a").join()
    assertEquals(emptyList(), queries)
    assertEquals(listOf("/m/Uno", "/m/Uno"), pages)
  }

  @Test
  fun itStaysAfterARestartInTheShapeTheExpoAppSyncs() = runTest {
    val sources = opened()
    sources.take("a")
    until { "Uno" in table() }
    assertEquals("""{"1":{"a":{"url":"/m/Uno","title":"Uno","thumbnailUrl":null,"memo":"{\"k\":1}"}}}""", table())
    val again = open()
    kept.loaded()
    assertEquals("/m/Uno", manual("a")?.url)
    again.wait { it.sources.isNotEmpty() }
  }

  @Test
  fun itsTitleFindsTheMangaOnOtherSources() = runTest {
    val sources = opened()
    answers["search b"] = { if (queries.last() == "b Uno") found("Uno") else found() }
    sources.take("a")
    sources.rescan("b").join()
    assertTrue("b Uno" in queries, "$queries")
    assertEquals(true, probe("b")?.matched)
  }

  @Test
  fun choosingItOnTheChosenSourceShowsItsChapters() = runTest {
    val sources = opened()
    sources.choose("a")
    assertEquals("Search on Source a", sources.wait { it.notice?.title == "No match" }.notice?.search)
    sources.take("a")
    sources.shows(3, 2, 1)
    assertEquals("/m/Uno", kept.state.value.match(1)?.manga?.url)
  }

  @Test
  fun onAnExcludedSourceTheNextReadDecides() = runTest {
    val sources = opened()
    sources.exclude("a", Reason.Other).join()
    sources.take("a")
    assertEquals(listOf("a", "b"), sources.wait { it.excluded.isEmpty() }.sources.map { it.source.id }.sorted())
    assertEquals(false, kept.state.value.judged(1).byHand("a"))
  }

  @Test
  fun otherSourcesWithThatTitleFollowIt() = runTest {
    val sources = opened("abc")
    answers["search c"] = { found("Other") }
    sources.searchTitles(listOf("a", "b", "c"))
    sources.wait { now -> "abc".all { now.rail("$it")?.loading == false } }
    val said = backgroundScope.async { sources.switched.first() }
    testScheduler.runCurrent()
    sources.match("a", "/m/Uno").join()
    assertEquals(Said("Matched 1 more source by title", "Unmatch"), said.await())
    assertEquals("title", manual("b")?.by)
    assertEquals(true, probe("b")?.matched)
    assertNull(manual("c"))
    // Settled, those leave the search.
    assertEquals(listOf("c"), "abc".map { "$it" }.filter { sources.state.value.rail(it) != null })
  }

  @Test
  fun aLaterResultFollowsItToo() = runTest {
    val sources = opened()
    sources.take("a")
    queries.clear()
    sources.searchTitles(listOf("b"))
    until { manual("b") != null }
    assertEquals("title", manual("b")?.by)
    until { probe("b")?.matched == true }
  }

  @Test
  fun aSourceWithAMatchOfItsOwnDoesNotFollow() = runTest {
    val sources = opened()
    answers["search b"] = { found("One", "Uno") }
    sources.rescan("b").join()
    sources.searchTitles(listOf("a", "b"))
    sources.wait { now -> "ab".all { now.rail("$it")?.loading == false } }
    sources.match("a", "/m/Uno").join()
    assertNull(manual("b"))
    assertEquals("/m/One", files.chapters(1, "b")?.manga?.url)
  }

  @Test
  fun aFollowerThatTakesTheReadingSourceSaysSoAndCanBeUndone() = runTest {
    val sources = opened("abc")
    answers["search c"] = { found("One") }
    sources.scan().join()
    sources.wait { it.chosen?.id == "c" && it.chapters.isNotEmpty() }
    answers["chapters b"] = { chapters(5, 4, 3, 2, 1) }
    sources.searchTitles(listOf("a", "b"))
    sources.wait { now -> "ab".all { now.rail("$it")?.loading == false } }
    val said = mutableListOf<String>()
    backgroundScope.async { sources.switched.collect { said += it.text } }
    testScheduler.runCurrent()
    sources.match("a", "/m/Uno").join()
    until { said.size == 2 }
    assertEquals(listOf("Matched 1 more source by title", "Now reading from Source b · +5"), said)
    assertEquals("b", kept.state.value.match(1)?.sourceId)
    sources.undo()
    assertEquals("/m/One", sources.wait { it.chosen?.id == "c" }.let { kept.state.value.match(1)?.manga?.url })
  }

  @Test
  fun aSourceThatFailedKeepsThePageItHad() = runTest {
    val sources = opened()
    answers["search b"] = { found("One", "Uno") }
    sources.choose("b")
    sources.shows(3, 2, 1)
    answers["chapters b"] = { error("HTTP 500") }
    sources.refresh().join()
    assertEquals(false, probe("b")?.matched)
    sources.searchTitles(listOf("a", "b"))
    sources.wait { now -> "ab".all { now.rail("$it")?.loading == false } }
    sources.match("a", "/m/Uno").join()
    assertNull(manual("b"))
    assertEquals("/m/One", files.chapters(1, "b")?.manga?.url)
  }

  @Test
  fun choosingThePageThatIsLoadingKeepsItsChapters() = runTest {
    val sources = opened()
    answers["search a"] = { found("One") }
    val late = CompletableDeferred<Unit>()
    answers["chapters a"] = { late.await(); chapters(2, 1) }
    sources.choose("a")
    sources.wait { it.loading }
    until { pages.isNotEmpty() }
    sources.searchTitles(listOf("a"))
    sources.wait { it.rail("a")?.loading == false }
    val scan = sources.match("a", "/m/One")
    sources.wait { it.busy }
    sources.stop("a")
    scan.join()
    late.complete(Unit)
    sources.shows(2, 1)
  }

  @Test
  fun unmatchLeavesThemWithoutAMatchAndNeverTakesThemAgain() = runTest {
    val sources = opened()
    sources.searchTitles(listOf("a", "b"))
    sources.wait { now -> "ab".all { now.rail("$it")?.loading == false } }
    sources.match("a", "/m/Uno").join()
    queries.clear()
    sources.undo()
    until { manual("b") == null && probe("b")?.matched == false }
    assertNull(files.chapters(1, "b"))
    assertEquals("Uno", manual("a")?.title)
    assertNull(sources.state.value.chosen, "the scan's choice goes with it")
    sources.searchTitles(listOf("b"))
    sources.wait { it.rail("b")?.loading == false }
    settle()
    assertNull(manual("b"))
    // Nothing was searched but what the user asked for.
    assertEquals(1, queries.size)
  }

  @Test
  fun removingItSearchesByTitleAgain() = runTest {
    val sources = opened()
    sources.choose("a")
    sources.wait { it.notice?.title == "No match" }
    sources.take("a")
    sources.shows(3, 2, 1)
    queries.clear()
    sources.unmatch("a").join()
    // Without the manga it is left out, as after any scan.
    sources.wait { now -> now.excluded.map { it.source.id } == listOf("a") }
    assertNull(manual("a"))
    assertNull(files.chapters(1, "a"))
    // Its own title would find it again.
    assertTrue(queries.isNotEmpty() && queries.all { it == "a One" }, "$queries")
    until { table() == """{"1":{}}""" }
  }

  @Test
  fun chaptersThatLandAfterRemovingItAreNotKept() = runTest {
    val sources = opened()
    sources.choose("a")
    sources.wait { it.notice?.title == "No match" }
    sources.take("a")
    sources.shows(3, 2, 1)
    val late = CompletableDeferred<Unit>()
    pages.clear()
    answers["chapters a"] = { late.await(); chapters(9) }
    val refresh = sources.refresh()
    until { pages.isNotEmpty() }
    sources.unmatch("a").join()
    late.complete(Unit)
    refresh.join()
    assertNull(files.chapters(1, "a"))
    assertEquals(false, probe("a")?.matched)
  }

  @Test
  fun theOldPagesChaptersThatLandAfterChoosingAreNotKept() = runTest {
    val sources = opened()
    answers["search a"] = { found("One", "Uno") }
    sources.choose("a")
    sources.shows(3, 2, 1)
    val late = CompletableDeferred<Unit>()
    answers["chapters a"] = { if (pages.last() == "/m/One") { late.await(); chapters(9) } else chapters(2, 1) }
    pages.clear()
    val refresh = sources.refresh()
    until { pages.isNotEmpty() }
    sources.take("a")
    sources.shows(2, 1)
    late.complete(Unit)
    refresh.join()
    assertEquals("/m/Uno", files.chapters(1, "a")?.manga?.url)
    sources.shows(2, 1)
  }

  @Test
  fun nothingChangesWhileTheSourceIsScanned() = runTest {
    val sources = opened()
    sources.searchTitles(listOf("a"))
    sources.wait { it.rail("a")?.loading == false }
    val go = CompletableDeferred<Unit>()
    answers["search a"] = { go.await(); found() }
    val scan = sources.rescan("a")
    sources.wait { it.busy }
    sources.match("a", "/m/Uno").join()
    assertNull(manual("a"))
    go.complete(Unit)
    scan.join()
  }

  @Test
  fun resetAllKeepsIt() = runTest {
    val sources = opened()
    sources.take("a")
    sources.resetExcluded().join()
    assertEquals("/m/Uno", manual("a")?.url)
  }

  @Test
  fun aResultsPageOpensOnItsSite() = runTest {
    answers["mangaWebUrl a"] = { "\"https://a.example.org/uno\"" }
    val sources = opened()
    assertEquals("https://a.example.org/uno", sources.website("a", "/m/Uno"))
    answers["mangaWebUrl a"] = { "null" }
    // The home of the site isn't what was asked for.
    assertNull(sources.website("a", "/m/Uno"))
    until { said == listOf("Couldn't open this manga's page") }
  }
}
