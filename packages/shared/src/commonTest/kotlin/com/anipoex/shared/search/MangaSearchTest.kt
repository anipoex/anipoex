package com.anipoex.shared.search

import com.anipoex.shared.Memory
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.Device
import com.anipoex.shared.anilist.FakeAniList
import com.anipoex.shared.anilist.json
import com.anipoex.shared.anilist.offline
import com.anipoex.shared.anilist.viewer
import com.anipoex.shared.community.Band
import com.anipoex.shared.home.Suggested
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.library.CardStats
import com.anipoex.shared.library.FakeAccount
import com.anipoex.shared.library.MemoryStore
import com.anipoex.shared.library.Work
import com.anipoex.shared.library.item
import com.anipoex.shared.library.lacks
import com.anipoex.shared.library.plan
import com.anipoex.shared.library.unplan
import com.anipoex.shared.session.Session
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.Notes
import com.apollographql.apollo.api.http.HttpResponse
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.jsonPrimitive

private const val FIGURES =
  """"weightedScore":72,"popularity":338000,"rankings":[{"__typename":"MediaRank","rank":12,"type":"RATED","allTime":true}]"""
private const val NO_FIGURES =
  """"weightedScore":null,"popularity":0,"rankings":[{"__typename":"MediaRank","rank":101,"type":"RATED","allTime":true}]"""

internal fun media(id: Int, figures: String = FIGURES, listed: Boolean = false) =
  """{"__typename":"Media","id":$id,"title":{"__typename":"MediaTitle","userPreferred":"Manga $id","english":null,"romaji":null,
  "native":null},"synonyms":[],"coverImage":{"__typename":"MediaCoverImage","large":"$id.jpg","extraLarge":"$id-xl.jpg","color":"#336699"},"genres":[],
  "status":"RELEASING","chapters":null,$figures,
  "mediaListEntry":${if (listed) """{"__typename":"MediaList","id":${id + 1000}}""" else null}}"""

internal fun found(
  ids: Iterable<Int>,
  next: Boolean = true,
  figures: String = FIGURES,
  listed: Set<Int> = emptySet(),
) =
  json(
    200,
    """{"data":{"Page":{"__typename":"Page","pageInfo":{"__typename":"PageInfo","hasNextPage":$next},
    "media":[${ids.joinToString { media(it, figures, it in listed) }}]}}}""",
  )

private fun suggested(id: Int, title: String): Suggested {
  val work = Work(id, title, null, null, null, null, null, null, null, emptyList(), emptyList())
  val item = work.item(CardStats(null, null, null, false, null), listed = false, art = null)
  return Suggested(work, item, null, null, null, null, null, null, null, null)
}

class MangaSearchTest {
  private var answer: suspend () -> HttpResponse = { found(1..30) }
  private val aniList = FakeAniList { if (it == "Viewer") viewer() else answer() }
  private val asked
    get() = aniList.asked.count { it == "MangaSearch" }

  private lateinit var session: Session
  private val suggested = MutableStateFlow<List<Suggested>?>(null)

  private fun test(token: String? = "abc", body: suspend TestScope.(MangaSearch) -> Unit) =
    runTest(timeout = 10.seconds) {
      val client = AniList(Device(), aniList)
      session = Session(MemoryStore(token), "5", client, backgroundScope)
      body(AniListSearch(client, session, Memory(), backgroundScope, suggested = suggested))
    }

  private suspend fun MangaSearch.settled() = state.first { !it.found.loading }

  private val SearchState.ids
    get() = found.items.map { it.id }

  @Test
  fun aSearchShowsItsFirstPageAndRemembersTheText() = test { search ->
    assertNull(search.state.value.params)
    search.submit(" moon ")
    assertTrue(search.state.value.found.loading)
    assertEquals((1..30).toList(), search.settled().ids)
    assertEquals(SearchParams("moon"), search.state.value.params)
    assertEquals("moon", aniList.variables.getValue("MangaSearch").getValue("search").jsonPrimitive.content)
    assertEquals(listOf("moon"), search.recent.value)
  }

  @Test
  fun forYouIsFoundOnTheDevice() = test { search ->
    search.open(SearchParams(recommended = true))
    assertTrue(search.state.value.found.loading)
    suggested.value = listOf(suggested(1, "Moon"), suggested(2, "Sun"))
    assertEquals(listOf(1, 2), search.settled().ids)
    assertTrue(search.state.value.found.ended)
    search.submit("moon")
    assertEquals(listOf(1), search.settled().ids)
    assertEquals(0, asked)
    // Off, the text goes to AniList.
    search.open(search.state.value.params!!.removable.first().without)
    assertEquals(30, search.settled().ids.size)
  }

  @Test
  fun forYouThatWasClosedShowsNothing() = test { search ->
    search.open(SearchParams(recommended = true))
    search.close()
    suggested.value = listOf(suggested(1, "Moon"))
    testScheduler.runCurrent()
    assertEquals(SearchState(), search.state.value)
  }

  @Test
  fun anotherTextKeepsTheFilters() = test { search ->
    search.open(SearchParams("moon", genre = "Drama"))
    search.submit("")
    assertEquals(SearchParams(genre = "Drama"), search.settled().params)
    assertEquals(emptyList(), search.recent.value)
  }

  @Test
  fun theSameQuestionKeepsWhatItFound() = test { search ->
    search.submit("moon")
    search.settled()
    search.submit("moon")
    assertEquals(30, search.settled().ids.size)
    assertEquals(1, asked)
  }

  @Test
  fun aNewSearchDropsTheAnswerOfTheOldOne() = test { search ->
    val slow = CompletableDeferred<Unit>()
    val sent = CompletableDeferred<Unit>()
    answer = {
      answer = { found(5..6, next = false) }
      sent.complete(Unit)
      slow.await()
      found(1..2)
    }
    search.submit("moon")
    sent.await()
    search.submit("sun")
    assertEquals(listOf(5, 6), search.settled().ids)
    slow.complete(Unit)
    testScheduler.advanceUntilIdle()
    assertEquals(listOf(5, 6), search.state.value.ids)
  }

  @Test
  fun theNextPageAddsWhatIsNew() = test { search ->
    search.submit("moon")
    search.settled()
    answer = { found(30..40, next = false) }
    search.more()
    val all = search.settled()
    assertEquals((1..40).toList(), all.ids)
    assertTrue(all.found.ended)
    assertEquals("2", aniList.variables.getValue("MangaSearch").getValue("page").jsonPrimitive.content)
  }

  @Test
  fun aFailureIsAskedAgain() = test { search ->
    answer = { offline() }
    search.submit("moon")
    assertTrue(search.settled().found.failed)
    answer = { found(1..2, next = false) }
    search.submit("moon")
    assertEquals(listOf(1, 2), search.settled().ids)
  }

  /** The budget is for scrolling: what the user asks for goes at once. */
  @Test
  fun manySearchesInAMinuteAllGo() = test { search ->
    repeat(8) {
      search.submit("text $it")
      assertEquals(30, search.settled().ids.size)
    }
    assertEquals(8, asked)
  }

  @Test
  fun aCardSaysWhatReadersThink() = test { search ->
    search.submit("moon")
    val card = search.settled().found.items.first()
    assertEquals(CardStats("72%", Band.Fair, "#12", rated = true, members = "338k"), card.stats)
    assertEquals("Manga 1, Releasing, number 12 top rated, score 72 percent, 338 thousand members", card.spoken)
  }

  @Test
  fun whatIsNotKnownIsLeftOut() = test { search ->
    answer = { found(1..1, figures = NO_FIGURES) }
    search.submit("moon")
    val card = search.settled().found.items.single()
    assertEquals(CardStats(null, null, null, rated = false, members = null), card.stats)
    assertEquals("Manga 1, Releasing, no score", card.spoken)
  }

  @Test
  fun closedItForgetsWhatItFound() = test { search ->
    search.submit("moon")
    search.close()
    assertEquals(SearchState(), search.state.value)
    testScheduler.advanceUntilIdle()
    assertEquals(SearchState(), search.state.value)
  }

  @Test
  fun anotherAccountStartsWithNoSearch() = test { search ->
    search.submit("moon")
    search.settled()
    session.signOut()
    assertEquals(SearchState(), search.state.first { it.params == null })
  }

  @Test
  fun signedOutItAsksNothing() = test(token = null) { search ->
    search.submit("moon")
    assertTrue(search.settled().found.failed)
    assertEquals(0, asked)
  }

  /** Added from another device after the lists came: adding it here would lose its status. */
  @Test
  fun whatAniListHasInAListIsNotAdded() {
    val told = mutableListOf<List<Int>>()
    runTest(timeout = 10.seconds) {
      val account = FakeAccount(emptyList(), 1..2)
      account.instead = { operation, _ ->
        if (operation == "MangaSearch") found(listOf(1, 50, 51), listed = setOf(1, 50)) else null
      }
      val client = AniList(Device(), account.aniList)
      session = Session(MemoryStore("abc"), "5", client, backgroundScope)
      val library = AniListLibrary(client, session, Notes(), backgroundScope)
      val search = AniListSearch(client, session, Memory(), backgroundScope, suggested) { told += it }
      search.open(SearchParams("moon"))
      val found = search.settled().found.items
      library.state.first { it.lists.isNotEmpty() && !it.refreshing }
      assertEquals(listOf(false, false, true), found.map(library::lacks))
      assertEquals(listOf(listOf(1, 50)), told.toList())
    }
  }

  @Test
  fun nothingIsMissingUntilTheListsLoad() =
    runTest(timeout = 10.seconds) {
      val account = FakeAccount(emptyList(), 1..2)
      account.instead = { operation, _ ->
        when (operation) {
          "MangaSearch" -> found(listOf(1))
          "Library" -> offline()
          else -> null
        }
      }
      val client = AniList(Device(), account.aniList)
      session = Session(MemoryStore("abc"), "5", client, backgroundScope)
      val library = AniListLibrary(client, session, Notes(), backgroundScope)
      val search = AniListSearch(client, session, Memory(), backgroundScope, suggested)
      search.open(SearchParams("moon"))
      assertFalse(library.lacks(search.settled().found.items.single()))
    }

  @Test
  fun undoingAPlanSparesWhatChangedSince() =
    runTest(timeout = 10.seconds) {
      val account = FakeAccount(emptyList(), 1..2)
      account.instead = { operation, _ -> if (operation == "MangaSearch") found(listOf(50, 51)) else null }
      val client = AniList(Device(), account.aniList)
      session = Session(MemoryStore("abc"), "5", client, backgroundScope)
      val library = AniListLibrary(client, session, Notes(), backgroundScope)
      val search = AniListSearch(client, session, Memory(), backgroundScope, suggested)
      library.state.first { it.lists.isNotEmpty() && !it.refreshing }
      search.open(SearchParams("moon"))
      search.settled()
      library.plan(50)!!.join()
      library.plan(51)!!.join()
      val before = library.tracking(51)!!
      library.save(51, before, before.copy(progress = 3))!!.join()
      library.unplan(50)!!.join()
      assertNull(library.unplan(51))
      library.state.first { it.waiting.isEmpty() }
      assertEquals(setOf(1, 2, 51), account.rows.keys)
    }

  /** Its page was never opened. */
  @Test
  fun oneAddedOfflineIsListedAtOnce() =
    runTest(timeout = 10.seconds) {
      val account = FakeAccount(emptyList(), 1..2)
      account.instead = { operation, _ ->
        if (operation == "MangaSearch") found(listOf(50)) else if (operation == "SaveTracking") offline() else null
      }
      val client = AniList(Device(), account.aniList)
      session = Session(MemoryStore("abc"), "5", client, backgroundScope)
      val library = AniListLibrary(client, session, Notes(), backgroundScope)
      val search = AniListSearch(client, session, Memory(), backgroundScope, suggested)
      library.state.first { it.lists.isNotEmpty() && !it.refreshing }
      search.open(SearchParams("moon"))
      search.settled()
      library.plan(50)!!.join()
      assertEquals("Manga 50", library.state.value.waiting.single().title)
      assertEquals(ListStatus.Planning, library.tracking(50)?.status)
    }

  @Test
  fun aFoundMangaGoesIntoTheLists() =
    runTest(timeout = 10.seconds) {
      val account = FakeAccount(emptyList(), 1..2)
      account.instead = { operation, _ -> if (operation == "MangaSearch") found(listOf(50)) else null }
      val client = AniList(Device(), account.aniList)
      session = Session(MemoryStore("abc"), "5", client, backgroundScope)
      val library = AniListLibrary(client, session, Notes(), backgroundScope)
      val search = AniListSearch(client, session, Memory(), backgroundScope, suggested)
      library.state.first { it.lists.isNotEmpty() && !it.refreshing }
      search.open(SearchParams("moon"))
      search.settled()
      assertNull(library.tracking(50))
      library.plan(50)!!.join()
      library.state.first { it.waiting.isEmpty() }
      assertEquals(ListStatus.Planning, library.tracking(50)?.status)
      assertEquals("PLANNING", account.rows.getValue(50).status)
      assertTrue(50 in library.ids("PLANNING"))
    }
}
