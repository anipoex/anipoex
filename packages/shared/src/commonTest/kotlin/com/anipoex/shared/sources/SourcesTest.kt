package com.anipoex.shared.sources

import com.anipoex.shared.detail.MangaDetail
import com.anipoex.shared.detail.TitleRow
import com.anipoex.shared.extensions.Engine
import com.anipoex.shared.extensions.Extensions
import com.anipoex.shared.extensions.InstalledExtension
import com.anipoex.shared.extensions.Source
import com.anipoex.shared.tracking.Notes
import kotlin.random.Random
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.minutes
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.plus
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okio.FileSystem
import okio.IOException
import okio.Path
import okio.SYSTEM

private fun detail(id: Int, vararg titles: String) =
  MangaDetail(
    id, titles.first(), null, null, null, null, null, null, null, null,
    titles.map { TitleRow(if (it == titles.first()) "Romaji" else "Also known as", it) }, emptyList(), null, null,
  )

private fun chapters(vararg numbers: Int) =
  numbers.joinToString(prefix = """{"chapters":[""", postfix = "]}") {
    """{"url":"/c/$it","name":"Chapter $it","number":$it.0,"scanlator":null,"dateUpload":0,"memo":null}"""
  }

private fun found(vararg titles: String) =
  titles.joinToString(prefix = """{"mangas":[""", postfix = """],"hasNextPage":false}""") {
    """{"url":"/m/$it","title":"$it","thumbnailUrl":null,"memo":"{\"k\":1}"}"""
  }

class SourcesTest {
  private val notes = Notes()
  private val folder: Path = FileSystem.SYSTEM_TEMPORARY_DIRECTORY / "sources-${Random.nextLong()}"
  private val opened = MutableStateFlow<MangaDetail?>(null)
  private val progress = MutableStateFlow(0)
  private val installed = MutableStateFlow(listOf(extension("a"), extension("b")))
  private val asked = mutableListOf<String>()
  private val said = mutableListOf<String>()

  /** By "search a" or "chapters a"; one that throws is the source's failure. */
  private val answers = mutableMapOf<String, suspend () -> String>()

  private fun extension(id: String, home: String? = "https://$id.example.org") =
    InstalledExtension("pkg.$id", "Source $id", "1", "k", null, listOf(Source(id, "Source $id", "en", home)))

  /** A file can still be on its way when a test ends. */
  @AfterTest
  fun clean() = runTest {
    until {
      try {
        FileSystem.SYSTEM.deleteRecursively(folder)
        true
      } catch (_: IOException) {
        false
      }
    }
  }

  private fun TestScope.open(searchTime: Duration = 1.minutes): EngineSources {
    val scope = backgroundScope + Job(backgroundScope.coroutineContext[Job])
    val engine =
      object : Engine {
        override fun call(method: String, args: String, reply: (String) -> Unit) {
          val sent = Json.parseToJsonElement(args).jsonObject
          val name = "$method ${sent.getValue("sourceId").jsonPrimitive.content}"
          asked += name
          scope.async {
            val answer = answers[name] ?: { if (method == "search") found("One") else chapters(3, 2, 1) }
            reply(
              try {
                """{"result":${answer()}}"""
              } catch (failure: IllegalStateException) {
                """{"error":"${failure.message}"}"""
              }
            )
          }
        }
      }
    val sources =
      EngineSources(Extensions(engine), installed, Files(folder), notes, opened, progress, scope, {}, "en", { 1 }, searchTime)
    scope.async { sources.problems.collect(said::add) }
    return sources
  }

  private suspend fun Sources.wait(what: (SourcesState) -> Boolean) = state.first(what)

  private suspend fun Sources.shows(vararg numbers: Int) =
    wait { now -> !now.loading && !now.refreshing && now.chapters.map { it.number.toInt() } == numbers.toList() }

  /** For what no state says; the files are written on real threads. */
  private suspend fun until(done: () -> Boolean) = withContext(Dispatchers.Default) { while (!done()) delay(5) }

  private fun stored() = notes.read("source-matches")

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
