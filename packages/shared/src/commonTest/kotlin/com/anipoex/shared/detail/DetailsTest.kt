package com.anipoex.shared.detail

import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.Device
import com.anipoex.shared.anilist.FakeAniList
import com.anipoex.shared.anilist.json
import com.anipoex.shared.anilist.offline
import com.anipoex.shared.anilist.viewer
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.library.MemoryStore
import com.anipoex.shared.library.Publication
import com.anipoex.shared.library.entry
import com.anipoex.shared.library.group
import com.anipoex.shared.library.library
import com.anipoex.shared.session.Session
import com.anipoex.shared.sources.Season
import com.anipoex.shared.tracking.Notes
import com.anipoex.shared.tracking.ReadDates
import com.anipoex.shared.tracking.localDay
import com.apollographql.apollo.api.http.HttpResponse
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest

private fun staff(vararg people: Pair<String, String>) =
  people.withIndex().joinToString { (id, person) ->
    """{"__typename":"StaffEdge","role":"${person.first}","node":{"__typename":"Staff","id":$id,
    "name":{"__typename":"StaffName","full":"${person.second}"}}}"""
  }

internal fun page(
  id: Int = 1,
  synopsis: String = "Plot",
  more: String = "",
  start: String = """{"__typename":"FuzzyDate","year":2018}""",
  status: String = "FINISHED",
) =
  json(
    200,
    """{"data":{"Media":{"__typename":"Media","id":$id,"title":{"__typename":"MediaTitle","userPreferred":"Name",
    "english":"Name","romaji":"Namae","native":"名前"},"synonyms":["name","Other"],
    "coverImage":{"__typename":"MediaCoverImage","large":"c.jpg","extraLarge":"c-xl.jpg","color":null},"genres":["Action"],"status":"$status",
    "chapters":40,"bannerImage":"b.jpg","description":"$synopsis","format":"MANGA","countryOfOrigin":"KR",
    "startDate":$start,"endDate":{"__typename":"FuzzyDate","year":2020},
    "staff":{"__typename":"StaffConnection","edges":[${staff("Art" to "Artist", "Story" to "Writer")}]}$more}}}""",
  )

private fun reads(latest: List<Triple<Long, String, String?>>, earliest: List<Triple<Long, String, String?>>): HttpResponse {
  fun list(reads: List<Triple<Long, String, String?>>) =
    reads.joinToString(prefix = """{"__typename":"Page","activities":[""", postfix = "]}") { (at, status, progress) ->
      """{"__typename":"ListActivity","createdAt":$at,"status":"$status","progress":${progress?.let { "\"$it\"" }}}"""
    }
  return json(200, """{"data":{"latest":${list(latest)},"earliest":${list(earliest)}}}""")
}

class DetailsTest {
  private val device = Device()
  private var detail: suspend () -> HttpResponse = { page() }
  private var reads: () -> HttpResponse = { offline() }
  private var lists = { library(group("Reading", false, entry(1), entry(2))) }
  private val aniList = FakeAniList {
    when (it) {
      "Viewer" -> viewer()
      "Library" -> lists()
      "MangaDetail" -> detail()
      "MangaReadDates" -> reads()
      "Prequels" -> offline()
      "DeleteTracking" -> json(200, """{"data":{"DeleteMediaListEntry":{"__typename":"Deleted","deleted":true}}}""")
      else -> error(it)
    }
  }

  private val seasons = mutableListOf<Pair<Int, Season>>()

  /** Those said to be in the lists. */
  private val told = mutableListOf<Int>()

  /** Those whose page was opened. */
  private val opened = mutableListOf<Int>()

  private class App(val session: Session, val library: AniListLibrary, val details: Details) {
    suspend fun settled() = details.state.first { !it.loading }
  }

  private suspend fun TestScope.open(): App {
    val client = AniList(device, aniList)
    val session = Session(MemoryStore("abc"), "5", client, backgroundScope)
    val library = AniListLibrary(client, session, Notes(), backgroundScope)
    library.state.first { it.lists.isNotEmpty() && !it.refreshing }
    val details =
      AniListDetails(
        client, session, library, { id, chain -> seasons += id to chain.season }, backgroundScope, { opened += it },
      ) { told += it }
    return App(session, library, details)
  }

  private fun test(body: suspend TestScope.() -> Unit) = runTest(timeout = 10.seconds, testBody = body)

  @Test
  fun showsWhatTheLibraryKnowsAtOnce() = test {
    val app = open()
    val answer = CompletableDeferred<HttpResponse>()
    detail = { answer.await() }
    app.details.open(1)
    val first = app.details.state.value
    assertEquals("Manga 1" to true, first.manga?.title to first.loading)
    answer.complete(page())
    assertEquals("Plot", app.settled().manga?.synopsis)
  }

  @Test
  fun itsPageOpenedAgainIsSaidToo() = test {
    val app = open()
    app.details.open(1)
    app.settled()
    app.details.open(1)
    assertEquals(listOf(1, 1), opened)
  }

  @Test
  fun aMangaInTheListsIsTold() = test {
    val app = open()
    app.details.open(9)
    app.settled()
    assertEquals(emptyList(), told)
    detail = { page(8, more = ""","mediaListEntry":{"__typename":"MediaList","id":4}""") }
    app.details.open(8)
    app.settled()
    assertEquals(listOf(8), told)
  }

  @Test
  fun thePageSaysWhatItIs() = test {
    val app = open()
    app.details.open(1)
    val manga = app.settled().manga!!
    assertEquals("Finished · 2020", manga.publication)
    assertEquals(Publication.Finished, manga.status)
    assertEquals("Manhwa" to "South Korea", manga.kind to manga.country)
    assertEquals("b.jpg", manga.banner)
    assertEquals("Writer", manga.author)
    assertEquals(40, manga.total)
    assertEquals(
      listOf("English" to "Name", "Romaji" to "Namae", "Native" to "名前", "Also known as" to "Other"),
      manga.titles.map { it.label to it.title },
    )
  }

  @Test
  fun theSynopsisIsPlainText() {
    assertEquals("A \"b\" & c\n\nD's", plainText("<i>A</i> &quot;b&quot; &amp; c<br><br />\n<BR>D&#039;s\n"))
  }

  @Test
  fun opensOfflineWithTheLastAnswer() = test {
    open().apply { details.open(1) }.settled()
    detail = { offline() }
    val app = open()
    app.details.open(1)
    val state = app.settled()
    assertEquals("Plot", state.manga?.synopsis)
    assertFalse(state.failed)
  }

  @Test
  fun whatCameBeforeIsKeptOnceItIsAllKnown() = test {
    detail = { page(more = relations(related("SEQUEL", 2))) }
    val app = open()
    app.details.open(1)
    app.settled()
    testScheduler.advanceUntilIdle()
    assertEquals(listOf(1 to true), seasons.map { (id, season) -> id to season.sequel })
    detail = { page(more = relations(related("PREQUEL", 2, 81))) }
    app.details.retry()!!.join()
    assertEquals(1, seasons.size)
    assertFalse(app.details.state.value.failed)
  }

  /** What it has by then would replace all that is stored. */
  @Test
  fun signingOutHalfwayKeepsNoSeason() = test {
    val app = open()
    detail = {
      app.session.signOut()
      page(more = relations(related("PREQUEL", 2, 81)))
    }
    app.details.open(1)
    app.details.retry()!!.join()
    assertEquals(emptyList(), seasons)
  }

  @Test
  fun offlineWithNothingKeptOffersRetry() = test {
    detail = { offline() }
    val app = open()
    app.details.open(1)
    val state = app.settled()
    assertTrue(state.failed)
    assertEquals("Manga 1", state.manga?.title)

    detail = { page() }
    app.details.retry()!!.join()
    assertEquals("Plot", app.details.state.value.manga?.synopsis)
    assertFalse(app.details.state.value.failed)
  }

  @Test
  fun askingAgainKeepsThePageOnScreen() = test {
    val app = open()
    app.details.open(1)
    app.settled()
    val answer = CompletableDeferred<HttpResponse>()
    detail = { answer.await() }
    val asked = app.details.retry()!!
    assertEquals("Plot" to true, app.details.state.value.run { manga?.synopsis to loading })
    answer.complete(page(synopsis = "New"))
    asked.join()
    assertEquals("New", app.details.state.value.manga?.synopsis)
  }

  @Test
  fun anotherMangaNeverShowsTheLastOnes() = test {
    val app = open()
    val late = CompletableDeferred<HttpResponse>()
    detail = { late.await() }
    app.details.open(1)
    detail = { page(2, "Second") }
    app.details.open(2)
    assertEquals("Manga 2", app.details.state.value.manga?.title)
    late.complete(page(1, "First"))
    assertEquals("Second", app.settled().manga?.synopsis)
  }

  @Test
  fun aMangaTakenOffTheListStaysOpen() = test {
    val app = open()
    app.details.open(1)
    app.settled()
    lists = { library(group("Reading", false, entry(2))) }
    app.library.remove(1)!!.join()
    assertNull(app.library.tracking(1))
    assertEquals("Name", app.details.state.value.manga?.title)
  }

  @Test
  fun readDatesComeFromTheActivity() = test {
    val app = open()
    val day = 86_400L
    val latest = listOf(Triple(9 * day, "paused reading", null), Triple(8 * day, "read chapter", "38 - 40"))
    reads = { reads(latest, listOf(Triple(day, "plans to read", null), Triple(2 * day, "read chapter", "1 - 3"))) }
    assertEquals(ReadDates(localDay(2 * day), localDay(8 * day)), app.details.readDates(1))

    reads = { reads(latest, listOf(Triple(2 * day, "read chapter", "12"))) }
    assertEquals(ReadDates(null, localDay(8 * day)), app.details.readDates(1), "not from chapter 1")
  }

  @Test
  fun aRereadGivesNoStartDate() = test {
    val app = open()
    val first = Triple(1L, "read chapter", "1")
    reads = { reads(listOf(Triple(900_000L, "read chapter", "5"), Triple(500_000L, "completed", null)), listOf(first)) }
    assertEquals(ReadDates(null, localDay(900_000)), app.details.readDates(1))
    reads = { offline() }
    assertEquals(ReadDates(), app.details.readDates(1))
  }

  @Test
  fun readDatesAreAskedOnlyWhenTheyCouldBeUsed() = test {
    lists = { library(group("Completed", false, entry(1, "COMPLETED"), entry(2, progress = 0))) }
    val app = open()
    listOf(1, 2, 3).forEach { assertEquals(ReadDates(), app.details.readDates(it)) }
    assertEquals(0, aniList.asked.count { it == "MangaReadDates" })
  }
}
