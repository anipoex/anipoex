package com.anipoex.shared.reader

import com.anipoex.shared.anilist.json
import com.anipoex.shared.anilist.offline
import com.anipoex.shared.detail.DetailState
import com.anipoex.shared.downloads.InTheCloud
import com.anipoex.shared.extensions.Engine
import com.anipoex.shared.extensions.Extensions
import com.anipoex.shared.extensions.OpenChapter
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.library.FakeAccount
import com.anipoex.shared.library.Reopening
import com.anipoex.shared.sources.SeasonPart
import com.anipoex.shared.sources.SourceItem
import com.anipoex.shared.sources.SourcesState
import com.anipoex.shared.sources.detail
import com.anipoex.shared.tracking.Day
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.Notes
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withContext

private fun pages(count: Int) =
  (0 until count).joinToString(prefix = """{"result":[""", postfix = "]}") {
    """{"index":$it,"url":"","imageUrl":"$it"}"""
  }

private fun invalid() = json(400, """{"data":null,"errors":[{"message":"validation","status":400}]}""")

/** Manga 1 is on the list, with 5 of 40 read. */
class ReaderTest {
  private val account = FakeAccount(emptyList(), listOf(1))
  private val device = Reopening(account)
  private val positions = Positions(Notes()) { 1 }
  private val source = SourceItem("a", "Source A", "Source A", "en", null, null)
  private val rows = listOf(7.0, 6.0, 5.0).map { row(it, "/c/${it.toInt()}") }
  private val sources = MutableStateFlow(SourcesState(chosen = source, chapters = rows, progress = 5))
  private val details = MutableStateFlow(DetailState(detail(1, "One").copy(total = 40)))
  private var list: suspend () -> String = { pages(10) }
  private val asked = mutableListOf<String>()
  private val said = mutableListOf<String>()

  /** The downloaded chapter, or why it can't be read. */
  private var stored: () -> OpenChapter? = { null }

  /** Whose pages were opened. */
  private val paged = mutableListOf<Int>()
  private lateinit var library: AniListLibrary

  private fun test(body: suspend TestScope.() -> Unit) = runTest(timeout = 10.seconds, testBody = body)

  private suspend fun TestScope.reader(): Reader {
    library = device.open(this).library as AniListLibrary
    val engine =
      object : Engine {
        override fun call(method: String, args: String, reply: (String) -> Unit) {
          asked += method
          backgroundScope.launch { reply(if (method == "pages") list() else """{"result":{"uri":"file:/p"}}""") }
        }
      }
    val reader =
      EngineReader(
        Extensions(engine), { manga, source, url -> stored().also { asked += "stored $manga $source $url" } },
        positions, details, sources, library, library::keepRead, paged::add, backgroundScope,
      ) {
        Day(2026, 1, 2)
      }
    backgroundScope.launch { reader.said.collect(said::add) }
    return reader
  }

  private suspend fun Reader.shows(what: (ReaderState) -> Boolean) = state.first { it != null && what(it) }!!

  private suspend fun Reader.opened(chapter: String): ReaderState {
    open(chapter)
    return shows { it.chapter.id == chapter && !it.loading }
  }

  private suspend fun Reader.saved() = shows { it.ending?.step == Ending.Step.Saved }.ending!!

  private suspend fun settle() = withContext(Dispatchers.Default) { delay(60) }

  private fun progress() = library.tracking(1)?.progress

  @Test
  fun aChapterOpensAtItsSavedPage() = test {
    positions.keep(1, position(6.0, page = 8, offset = 0.4, chapter = "/c/6"))
    val reader = reader()
    val state = reader.opened("/c/6")
    assertEquals("One" to "Chapter 6", state.title to state.name)
    assertEquals(10, state.pages)
    assertEquals("Load chapter 7", state.next)
    assertEquals(Spot(8, 0.4), reader.spot)
    assertEquals("file:/p", reader.image(0))
    reader.opened("/c/7")
    assertEquals(Spot(), reader.spot)
    assertNull(reader.state.value?.next)
  }

  /** From Home, whose manga has no page open. */
  @Test
  fun aChapterOpensWithoutItsPage() = test {
    val reader = reader()
    details.value = DetailState()
    sources.value = SourcesState()
    val opening = async { reader.open(1, "/c/6") }
    runCurrent()
    assertEquals(listOf(1), paged)
    assertNull(reader.state.value)
    details.value = DetailState(detail(1, "One"))
    sources.value = SourcesState(chosen = source, chapters = rows, progress = 5)
    assertTrue(opening.await())
    assertEquals("Chapter 6", reader.state.value?.name)
  }

  @Test
  fun aChapterThatIsGoneIsNotWaitedForLong() = test {
    val reader = reader()
    assertFalse(reader.open(1, "/c/99"))
    assertNull(reader.state.value)
  }

  /** The page underneath may still be another manga's, from the same source. */
  @Test
  fun anotherMangasChapterIsNotTaken() = test {
    val reader = reader()
    details.value = DetailState(detail(2, "Two"))
    assertFalse(reader.open(1, "/c/6"))
    assertNull(reader.state.value)
  }

  /** Its card must not open its page over the one asked for later. */
  @Test
  fun theLastOneAskedForWins() = test {
    val reader = reader()
    details.value = DetailState()
    val first = async { reader.open(1, "/c/6") }
    runCurrent()
    assertFalse(reader.open(2, "/c/6"))
    assertTrue(first.await())
    assertNull(reader.state.value)
  }

  @Test
  fun anotherSourcesPageDoesNotCount() = test {
    positions.keep(1, position(6.0, page = 8, chapter = "/c/6", source = "b"))
    val reader = reader()
    reader.opened("/c/6")
    assertEquals(Spot(), reader.spot)
  }

  @Test
  fun aShorterReuploadOpensAtItsLastPage() = test {
    positions.keep(1, position(6.0, page = 30, chapter = "/c/6"))
    val reader = reader()
    reader.opened("/c/6")
    assertEquals(Spot(10), reader.spot)
  }

  @Test
  fun aFailedListSaysWhyAndCanBeAskedAgain() = test {
    list = { """{"error":"Login first"}""" }
    val reader = reader()
    assertEquals("Login first", reader.opened("/c/6").problem)
    assertFailsWith<IllegalStateException> { reader.image(0) }
    list = { pages(0) }
    assertFalse(reader.reload())
    assertEquals("The source has no pages for this chapter.", reader.state.value?.problem)
    list = { pages(3) }
    assertTrue(reader.reload())
    assertEquals(3 to null, reader.state.value?.run { pages to problem })
  }

  @Test
  fun aDownloadedChapterNeedsNoSource() = test {
    stored = { OpenChapter(List(4) { { "file:/$it" } }) }
    val reader = reader()
    assertEquals(4, reader.opened("/c/6").pages)
    assertEquals("file:/2", reader.image(2))
    assertEquals(listOf("stored 1 a /c/6"), asked)
  }

  @Test
  fun aDownloadThatCannotBeReadComesFromTheSource() = test {
    stored = { throw InTheCloud() }
    val reader = reader()
    assertEquals(10 to null, reader.opened("/c/6").run { pages to problem })
    list = { """{"error":"No connection"}""" }
    // What would help is that file, not the source.
    assertEquals(InTheCloud().message, reader.opened("/c/7").problem)
    stored = { error("Damaged") }
    assertEquals("No connection", reader.opened("/c/5").problem)
  }

  @Test
  fun everyRetryJoinsOneRequest() = test {
    val reader = reader()
    val first = reader.opened("/c/6").list
    assertEquals(listOf(true, true), listOf(async { reader.reload() }, async { reader.reload() }).awaitAll())
    assertEquals(2, asked.count { it == "pages" })
    assertEquals(first + 1, reader.state.value?.list)
  }

  @Test
  fun aFailedReloadKeepsThePages() = test {
    val reader = reader()
    reader.opened("/c/6")
    list = { """{"error":"Offline"}""" }
    assertFalse(reader.reload())
    assertEquals(10, reader.state.value?.pages)
    assertEquals("file:/p", reader.image(2))
  }

  @Test
  fun anAnswerForAChapterAlreadyLeftIsIgnored() = test {
    val slow = CompletableDeferred<Unit>()
    list = { slow.await(); pages(3) }
    val reader = reader()
    reader.open("/c/6")
    runCurrent()
    list = { pages(10) }
    reader.opened("/c/7")
    slow.complete(Unit)
    settle()
    assertEquals(10, reader.state.value?.pages)
    reader.close()
    assertNull(reader.state.value)
  }

  @Test
  fun thePageIsKeptOnceStill() = test {
    val reader = reader()
    reader.opened("/c/6")
    reader.scrolled(Spot(2, 0.5))
    advanceTimeBy(500)
    reader.scrolled(Spot(3, 0.256))
    advanceTimeBy(799)
    runCurrent()
    assertNull(positions[1])
    advanceTimeBy(1)
    runCurrent()
    assertEquals(3 to 0.26, positions[1]?.run { page to offset })
    assertEquals(10 to "a", positions[1]?.run { pages to sourceId })
  }

  @Test
  fun leavingKeepsItAtOnce() = test {
    val reader = reader()
    reader.opened("/c/6")
    reader.scrolled(Spot(2, 1.0))
    reader.left()
    assertEquals(2 to 0.99, positions[1]?.run { page to offset })
    reader.scrolled(Spot(4))
    reader.close()
    assertEquals(4, positions[1]?.page)
  }

  @Test
  fun aChapterLeftUnscrolledKeepsItsTop() = test {
    val reader = reader()
    reader.opened("/c/6")
    reader.close()
    assertEquals("/c/6" to 1, positions[1]?.run { chapterId to page })
  }

  @Test
  fun aChapterWithoutPagesKeepsNothing() = test {
    list = { """{"error":"Offline"}""" }
    val reader = reader()
    reader.opened("/c/6")
    reader.scrolled(Spot(2))
    reader.close()
    assertNull(positions[1])
  }

  @Test
  fun aChapterReadBeforeKeepsNothing() = test {
    val reader = reader()
    reader.opened("/c/5")
    reader.scrolled(Spot(2))
    reader.close()
    assertNull(positions[1])
  }

  @Test
  fun anotherSeasonsChapterKeepsNothing() = test {
    sources.value = sources.value.copy(next = listOf(row(-1.0, "/next", part = SeasonPart.Next)))
    val reader = reader()
    assertEquals("Title /next", reader.opened("/next").name)
    reader.scrolled(Spot(2))
    reader.left()
    assertNull(positions[1])
    reader.ended()
    reader.close()
    settle()
    assertNull(positions[1])
    assertEquals(5, progress())
  }

  @Test
  fun theEndSavesTheProgressOnce() = test {
    val reader = reader()
    reader.opened("/c/6")
    reader.ended()
    assertEquals(Ending.Step.Saving, reader.state.value?.ending?.step)
    assertEquals(Ending(Ending.Step.Saved, listOf("Progress → 6/40")), reader.saved())
    reader.ended()
    reader.scrolled(Spot(10, 0.5))
    reader.next()
    assertEquals("/c/7", reader.shows { !it.loading }.chapter.id)
    assertNull(reader.state.value?.ending)
    assertEquals(listOf(1), account.changed)
    assertNull(positions[1])
    assertEquals(emptyList(), said)
  }

  @Test
  fun theEndTakesThePageAwayAndUndoBringsItBack() = test {
    positions.keep(1, position(6.0, page = 8, chapter = "/c/6"))
    val reader = reader()
    reader.opened("/c/6")
    reader.ended()
    assertNull(positions[1])
    reader.saved()
    assertEquals(6, progress())
    reader.undo()
    assertNull(reader.state.value?.ending)
    settle()
    assertEquals(5, progress())
    assertEquals(8, positions[1]?.page)
    assertEquals(5, account.rows.getValue(1).progress)
    reader.scrolled(Spot(10))
    reader.close()
    assertEquals(8, positions[1]?.page)
  }

  @Test
  fun aRereadSavesNothing() = test {
    val reader = reader()
    reader.opened("/c/5")
    reader.ended()
    settle()
    assertNull(reader.state.value?.ending)
    assertEquals(emptyList(), account.changed)
  }

  @Test
  fun aMangaOffTheListAsksFirst() = test {
    details.value = DetailState(detail(2, "Two"))
    val reader = reader()
    reader.opened("/c/6")
    reader.ended()
    val ending = reader.shows { it.ending != null }.ending!!
    val changes = listOf("Status → Reading", "Progress → 6", "Start date → Jan 2, 2026")
    assertEquals(Ending(Ending.Step.Confirm, changes), ending)
    assertNull(library.tracking(2))
    reader.add()
    reader.saved()
    assertEquals("CURRENT" to 6, account.rows.getValue(2).run { status to progress })
    reader.undo()
    settle()
    assertNull(account.rows[2])
  }

  @Test
  fun aRefusedAdditionAsksAgain() = test {
    details.value = DetailState(detail(2, "Two"))
    account.instead = { operation, _ -> if (operation == "SaveTracking") invalid() else null }
    val reader = reader()
    reader.opened("/c/6")
    reader.ended()
    reader.add()
    assertEquals(Ending.Step.Saving, reader.state.value?.ending?.step)
    assertNotNull(reader.shows { it.ending?.step == Ending.Step.Confirm })
    assertNull(library.tracking(2))
  }

  @Test
  fun notNowIsAskedOnlyOnce() = test {
    details.value = DetailState(detail(2, "Two"))
    val reader = reader()
    reader.opened("/c/6")
    reader.ended()
    reader.notNow()
    assertNull(reader.state.value?.ending)
    reader.opened("/c/7")
    reader.ended()
    assertNull(reader.state.value?.ending)
    reader.close()
    reader.opened("/c/7")
    reader.ended()
    assertEquals(Ending.Step.Confirm, reader.state.value?.ending?.step)
  }

  @Test
  fun offlineItWaitsOnTheDevice() = test {
    val reader = reader()
    account.instead = { _, _ -> offline() }
    reader.opened("/c/6")
    reader.ended()
    assertEquals("Saved on this device", reader.saved().title)
    reader.opened("/c/7")
    reader.ended()
    reader.saved()
    assertEquals(7, progress())
    runCurrent()
    assertEquals(listOf("Progress saved on this device. It'll be sent later."), said)
  }

  @Test
  fun aRefusedSaveWaitsInSettings() = test {
    val reader = reader()
    account.instead = { operation, _ -> if (operation == "SaveTracking") invalid() else null }
    reader.opened("/c/6")
    reader.ended()
    assertTrue(reader.saved().onDevice)
    runCurrent()
    assertEquals(6, progress())
    assertTrue(library.state.value.waiting.single().refused)
    assertEquals(listOf("AniList didn't take your progress. Retry it in Settings."), said)
  }

  /** Reads to [chapter] with no connection, then finds AniList as [elsewhere] left it. */
  private suspend fun TestScope.readOffline(chapter: String, undo: Boolean = false, elsewhere: FakeAccount.Row.() -> Unit) {
    val reader = reader()
    account.instead = { _, _ -> offline() }
    reader.opened(chapter)
    reader.ended()
    reader.saved()
    if (undo) reader.undo()
    settle()
    // First, as a try of its own can come between the two.
    account.rows.getValue(1).elsewhere()
    account.instead = { _, _ -> null }
    library.refresh().join()
    settle()
    assertEquals(emptyList(), library.state.value.waiting)
  }

  @Test
  fun whatWaitedNeverLowersTheProgress() = test {
    readOffline("/c/6") { progress = 9 }
    assertEquals(9, account.rows.getValue(1).progress)
    assertEquals(9, progress())
  }

  @Test
  fun whatWaitedIsSentPastAniLists() = test {
    readOffline("/c/7") { progress = 6 }
    assertEquals(7, account.rows.getValue(1).progress)
  }

  @Test
  fun aPauseElsewhereStaysAsTheLastChapterIsSent() = test {
    details.value = DetailState(detail(1, "One").copy(total = 7))
    readOffline("/c/7") { status = "PAUSED" }
    assertEquals("PAUSED" to 7, account.rows.getValue(1).run { status to progress })
  }

  @Test
  fun undoingWhatWaitsNeverLowersTheProgress() = test {
    readOffline("/c/6", undo = true) { progress = 9 }
    assertEquals(9, account.rows.getValue(1).progress)
  }

  @Test
  fun undoingWhatWaitsPutsTheStatusBack() = test {
    details.value = DetailState(detail(1, "One").copy(total = 7))
    readOffline("/c/7", undo = true) {}
    assertEquals("CURRENT" to 5, account.rows.getValue(1).run { status to progress })
    assertEquals(ListStatus.Reading to 5, library.tracking(1)?.run { status to progress })
  }

  @Test
  fun theEndSavesTheNumberTheChapterHasNow() = test {
    sources.value = sources.value.copy(chapters = listOf(row(127.0, "/c/7"), row(126.0, "/c/6")))
    val reader = reader()
    assertEquals("Chapter 126", reader.opened("/c/6").name)
    sources.value = sources.value.copy(chapters = rows)
    assertEquals("Load chapter 7", reader.shows { it.name == "Chapter 6" }.next)
    details.value = DetailState(detail(1, "One").copy(total = 6))
    reader.scrolled(Spot(2))
    reader.left()
    assertEquals(6.0, positions[1]?.number)
    reader.ended()
    val changes = listOf("Status → Completed", "Progress → 6/6", "Finish date → Jan 2, 2026")
    assertEquals(changes, reader.saved().changes)
    assertEquals(6, progress())
  }

  @Test
  fun anotherSpellWithoutAnswerIsToldAgain() = test {
    val reader = reader()
    account.instead = { _, _ -> offline() }
    reader.opened("/c/6")
    reader.ended()
    reader.saved()
    account.instead = { _, _ -> null }
    sources.value = sources.value.copy(chapters = listOf(row(8.0, "/c/8")) + rows)
    reader.opened("/c/7")
    reader.ended()
    assertFalse(reader.saved().onDevice)
    account.instead = { _, _ -> offline() }
    reader.opened("/c/8")
    reader.ended()
    reader.saved()
    runCurrent()
    assertEquals(List(2) { "Progress saved on this device. It'll be sent later." }, said)
  }

  @Test
  fun undoLeavesWhatWasReadFurtherElsewhere() = test {
    val reader = reader()
    reader.opened("/c/6")
    reader.ended()
    reader.saved()
    account.rows.getValue(1).progress = 9
    library.refresh().join()
    reader.undo()
    settle()
    assertEquals(9, account.rows.getValue(1).progress)
    assertNull(reader.state.value?.ending)
  }

  @Test
  fun progressFromAnywhereDropsAReadPage() = test {
    positions.keep(1, position(6.0, chapter = "/c/6"))
    positions.keep(3, position(6.0, chapter = "/c/6"))
    reader()
    settle()
    assertEquals(8, positions[1]?.page)
    account.rows.getValue(1).progress = 6
    library.refresh().join()
    settle()
    assertNull(positions[1])
    assertNotNull(positions[3])
  }

  @Test
  fun theButtonFollowsThePageAndTheProgress() = test {
    val reader = reader()
    assertEquals("Continue, chapter 6", reader.resume.first { it != null }?.spoken)
    reader.opened("/c/7")
    reader.scrolled(Spot(3))
    reader.close()
    assertEquals("Page 3 of 10", reader.resume.first { it?.chapter?.id == "/c/7" }?.page)
    reader.clearPage()
    assertNull(reader.resume.first { it?.chapter?.id == "/c/6" }?.page)
    sources.value = SourcesState()
    reader.resume.first { it == null }
  }

  @Test
  fun anotherMangasPageClosesIt() = test {
    val reader = reader()
    reader.opened("/c/6")
    details.value = DetailState(detail(2, "Two"))
    reader.state.first { it == null }
  }
}
