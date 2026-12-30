package com.anipoex.shared.sources

import com.anipoex.shared.extensions.Source
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.milliseconds
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withContext
import okio.FileSystem
import okio.SYSTEM

class SourcesTest : SourcesSetup() {
  @Test
  fun aSourceIsFoundByTitleAndItsChaptersShown() = runTest {
    val sources = open()
    opened.value = detail(1, "One")
    assertEquals("Pick a source", sources.wait { it.notice != null }.notice?.title)
    sources.choose("a")
    val now = sources.shows(3, 2, 1)
    assertEquals("Source a", now.chosen?.name)
    assertEquals("+3", now.sources.first().status.label)
    assertTrue(now.sources.first().chosen)
    assertEquals("""{"1":{"sourceId":"a","manga":{"url":"/m/One","title":"One","memo":"{\"k\":1}"}}}""", stored())
  }

  @Test
  fun theChoiceIsKeptBeforeTheSearchEnds() = runTest {
    answers["search a"] = { CompletableDeferred<String>().await() }
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    assertEquals("""{"1":{"sourceId":"a"}}""", stored())
    assertTrue(sources.wait { it.chosen != null }.loading)
  }

  @Test
  fun aSearchCutShortGoesOnWhenTheMangaOpens() = runTest {
    notes.write("source-matches", """{"1":{"sourceId":"a","auto":true}}""")
    val sources = open()
    opened.value = detail(1, "One")
    sources.shows(3, 2, 1)
    assertTrue("\"auto\":true" in stored()!!, "still the scan's choice")
  }

  @Test
  fun everyTitleIsTriedBeforeSayingNoMatch() = runTest {
    answers["search a"] = { found("One Party") }
    val sources = open()
    opened.value = detail(1, "One", "Uno")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    val now = sources.wait { it.notice?.title == "No match" }
    assertEquals(listOf("search a", "search a"), asked)
    assertEquals("no match", now.sources.first { it.chosen }.status.label)
    assertEquals("""{"1":{"sourceId":"a","manga":null}}""", stored())
  }

  @Test
  fun aFailedSearchSaysSoAndCanBeTriedAgain() = runTest {
    answers["search a"] = { error("HTTP 403") }
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    val now = sources.wait { it.notice?.title == "Couldn't search Source a" }
    assertEquals(Remedy.Retry, now.notice?.remedy)
    assertEquals("HTTP 403", now.sources.first { it.chosen }.error)
    assertEquals("""{"1":{"sourceId":"a"}}""", stored())
    answers -= "search a"
    sources.refresh().join()
    sources.shows(3, 2, 1)
  }

  @Test
  fun aSourceThatNeverAnswersIsAFailure() = runTest {
    answers["search a"] = { CompletableDeferred<String>().await() }
    val sources = open(searchTime = 50.milliseconds)
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    sources.wait { it.sources.find { row -> row.chosen }?.error == "Source timed out" }
  }

  @Test
  fun aStoredListOpensWithoutAskingTheSource() = runTest {
    val first = open()
    opened.value = detail(1, "One")
    first.wait { it.sources.isNotEmpty() }
    first.choose("a")
    first.shows(3, 2, 1)
    until { FileSystem.SYSTEM.exists(folder / "source-probes.json") }
    asked.clear()
    val again = open()
    assertEquals("+3", again.shows(3, 2, 1).sources.first().status.label, "what the source had is kept too")
    assertEquals(emptyList(), asked)
  }

  @Test
  fun goingBackToASourceDoesNotSearchAgain() = runTest {
    answers["chapters b"] = { chapters(9, 8, 7, 6, 5, 4, 3, 2, 1) }
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    sources.shows(3, 2, 1)
    sources.choose("b")
    sources.shows(9, 8, 7, 6, 5, 4, 3, 2, 1)
    asked.clear()
    sources.choose("a")
    val now = sources.shows(3, 2, 1)
    assertEquals(emptyList(), asked)
    assertEquals(listOf("b"), now.switches.map { it.source.id })
    assertEquals(6, now.ahead)
  }

  @Test
  fun aLaterChoiceWinsOverASlowSearch() = runTest {
    val slow = CompletableDeferred<String>()
    answers["search a"] = { slow.await() }
    answers["chapters b"] = { chapters(9) }
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    sources.choose("b")
    sources.shows(9)
    slow.complete(found("One"))
    testScheduler.advanceUntilIdle()
    assertEquals("b", sources.shows(9).chosen?.id)
    assertTrue("\"b\"" in stored()!!)
  }

  @Test
  fun anotherMangaDoesNotGetTheLateAnswer() = runTest {
    val slow = CompletableDeferred<String>()
    answers["chapters a"] = { slow.await() }
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    until { "chapters a" in asked }
    opened.value = detail(2, "Two")
    sources.wait { it.notice?.title == "Pick a source" }
    slow.complete(chapters(3, 2, 1))
    testScheduler.advanceUntilIdle()
    assertEquals(emptyList(), sources.state.value.chapters)
    until { FileSystem.SYSTEM.exists(folder / "chapters" / "1-a.json") }
    opened.value = detail(1, "One")
    sources.shows(3, 2, 1)
    assertEquals(1, asked.count { it == "chapters a" }, "kept for its own manga")
  }

  /** Some sources refuse a second read of a manga while one runs. */
  @Test
  fun twoLoadsOfOnePageShareTheCall() = runTest {
    val slow = CompletableDeferred<String>()
    answers["chapters a"] = { slow.await() }
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    until { "chapters a" in asked }
    val refresh = sources.refresh()
    // The second load reads a file before it asks.
    withContext(Dispatchers.Default) { delay(100) }
    slow.complete(chapters(1))
    refresh.join()
    sources.shows(1)
    assertEquals(1, asked.count { it == "chapters a" })
  }

  @Test
  fun aFailedRefreshKeepsTheRowsAndSaysSo() = runTest {
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    sources.shows(3, 2, 1)
    answers["chapters a"] = { error("down") }
    sources.refresh().join()
    val now = sources.shows(3, 2, 1)
    assertNull(now.notice)
    assertEquals("error", now.sources.first { it.chosen }.status.label)
    assertEquals(listOf("Couldn't refresh chapters"), said)
  }

  @Test
  fun chaptersThatNeverLoadedSayWhy() = runTest {
    answers["chapters a"] = { error("Login first") }
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    val notice = sources.wait { it.notice?.title == "Couldn't load chapters" }.notice
    assertEquals(Notice("Couldn't load chapters", "Login first", Remedy.Retry), notice)
  }

  @Test
  fun deselectingIsRememberedAndUndoBringsTheSourceBack() = runTest {
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    sources.shows(3, 2, 1)
    sources.switchTo("b")
    sources.wait { it.chosen?.id == "b" }
    sources.undo()
    assertEquals("a", sources.shows(3, 2, 1).chosen?.id)
    sources.deselect()
    assertEquals("""{"1":{"deselected":true}}""", stored())
    assertEquals("Pick a source", sources.wait { it.chosen == null }.notice?.title)
  }

  @Test
  fun undoGoesBackToBeforeTheSwitchItWasSaidFor() = runTest {
    installed.value += extension("c")
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    sources.shows(3, 2, 1)
    sources.switchTo("b")
    sources.choose("c")
    sources.undo()
    assertEquals("a", sources.shows(3, 2, 1).chosen?.id)

    sources.switchTo("b")
    opened.value = detail(2, "One")
    sources.wait { it.notice?.title == "Pick a source" }
    sources.choose("c")
    sources.undo()
    assertEquals("c", sources.shows(3, 2, 1).chosen?.id, "another manga's choice stays")
  }

  @Test
  fun anotherSourceIsAheadOnlyOfAListThatIsKnown() = runTest {
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("b")
    sources.shows(3, 2, 1)
    sources.choose("a")
    sources.shows(3, 2, 1)
    answers["chapters a"] = { error("down") }
    sources.refresh().join()
    assertEquals(0, sources.wait { it.sources.first { row -> row.chosen }.error != null }.ahead, "the kept list counts")
    sources.deselect()
    assertEquals(emptyList(), sources.wait { it.chosen == null }.switches)
  }

  @Test
  fun nothingIsAheadOfASourceWithoutTheManga() = runTest {
    answers["search a"] = { found("Other") }
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("b")
    sources.shows(3, 2, 1)
    sources.choose("a")
    val now = sources.wait { it.notice?.title == "No match" }
    assertEquals(listOf("b") to 0, now.switches.map { it.source.id } to now.ahead)
  }

  /** Read by an earlier run, whose list couldn't be written. */
  private suspend fun TestScope.behindItsProbe(): EngineSources {
    val first = open()
    opened.value = detail(1, "One")
    first.wait { it.sources.isNotEmpty() }
    first.choose("a")
    first.shows(3, 2, 1)
    val probes = folder / "source-probes.json"
    until { FileSystem.SYSTEM.exists(probes) }
    val later = FileSystem.SYSTEM.read(probes) { readUtf8() }.replace("\"latest\":3", "\"latest\":5")
    FileSystem.SYSTEM.write(probes) { writeUtf8(later) }
    asked.clear()
    return open()
  }

  @Test
  fun aListBehindWhatTheSourceHadShowsWhileItIsAskedAgain() = runTest {
    val again = CompletableDeferred<String>()
    val sources = behindItsProbe()
    answers["chapters a"] = { again.await() }
    assertEquals(3, sources.wait { it.refreshing }.chapters.size)
    again.complete(chapters(5, 4, 3, 2, 1))
    sources.shows(5, 4, 3, 2, 1)
    assertEquals(listOf("chapters a"), asked)
  }

  @Test
  fun aListBehindStaysWhenTheSourceFails() = runTest {
    val sources = behindItsProbe()
    answers["chapters a"] = { error("down") }
    assertNull(sources.shows(3, 2, 1).notice)
    assertEquals(listOf("chapters a"), asked)
  }

  @Test
  fun anUninstalledSourceAsksToChooseAgainAndComesBackWithIt() = runTest {
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    sources.shows(3, 2, 1)
    installed.value = listOf(extension("b"))
    assertEquals("Pick a source", sources.wait { it.chosen == null }.notice?.title)
    installed.value = emptyList()
    assertEquals("No sources installed", sources.wait { it.sources.isEmpty() }.notice?.title)
    installed.value = listOf(extension("a"))
    sources.shows(3, 2, 1)
  }

  @Test
  fun readingAChapterChangesWhatIsNew() = runTest {
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    sources.shows(3, 2, 1)
    progress.value = 2
    assertEquals("+1", sources.wait { it.progress == 2 }.sources.first().status.label)
  }

  @Test
  fun aBrokenFileIsReadAsNoList() = runTest {
    notes.write("source-matches", """{"1":{"sourceId":"a","manga":{"url":"/m/One","title":"One"}},"2":"old","3":[]}""")
    FileSystem.SYSTEM.createDirectories(folder / "chapters")
    for (path in listOf(folder / "chapters" / "1-a.json", folder / "source-probes.json"))
      FileSystem.SYSTEM.write(path) { writeUtf8("""{"manga":{"url":"/m/One"""") }
    val sources = open()
    opened.value = detail(1, "One")
    sources.shows(3, 2, 1)
    sources.choose("b")
    assertTrue("\"2\":\"old\"" in stored()!!, "what it can't read, it leaves alone")
  }

  /** An extension writes its own ids. */
  @Test
  fun aSourceIdNeverLeavesTheFolder() = runTest {
    installed.value = listOf(extension("../../x"))
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("../../x")
    sources.shows(3, 2, 1)
    assertEquals(emptyList(), FileSystem.SYSTEM.listOrNull(folder / "chapters").orEmpty().filter { "x" in it.name })
    assertNull(FileSystem.SYSTEM.listOrNull(folder.parent!!)?.find { it.name == "x.json" })
  }

  @Test
  fun theWebsiteIsTheMangasPageOrTheSourcesHome() = runTest {
    answers["mangaWebUrl a"] = { "\"https://a.example.org/one\"" }
    answers["mangaWebUrl b"] = { "\"intent://b\"" }
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    assertEquals("https://a.example.org", sources.website("a"), "not found there yet")
    for (id in listOf("a", "b")) {
      sources.choose(id)
      sources.wait { it.chosen?.id == id && it.chapters.isNotEmpty() }
    }
    assertEquals("https://a.example.org/one", sources.website("a"))
    assertEquals("https://b.example.org", sources.website("b"), "only a web address opens")
  }

  @Test
  fun aPageThatCannotBeOpenedSaysSo() = runTest {
    installed.value = listOf(extension("a", home = null))
    answers["mangaWebUrl a"] = { "null" }
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    sources.shows(3, 2, 1)
    answers["chapters a"] = { error("down") }
    sources.refresh().join()
    assertTrue(sources.wait { it.sources.first().error != null }.sources.first().website, "still offered after a failure")
    said.clear()
    assertNull(sources.website("a"))
    until { said.isNotEmpty() }
    assertEquals(listOf("Couldn't open this manga's page"), said)
  }
}
