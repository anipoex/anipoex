package com.anipoex.shared.library

import com.anipoex.shared.Settings
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.Device
import com.anipoex.shared.anilist.FakeAniList
import com.anipoex.shared.anilist.json
import com.anipoex.shared.anilist.offline
import com.anipoex.shared.anilist.refused
import com.anipoex.shared.anilist.viewer
import com.anipoex.shared.session.Session
import com.anipoex.shared.session.SessionState
import com.anipoex.shared.session.TokenStore
import com.anipoex.shared.settings.ListRefresh
import com.anipoex.shared.tracking.Notes
import com.apollographql.apollo.api.http.HttpResponse
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertIs
import kotlin.test.assertNotEquals
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Instant
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.yield

internal class MemoryStore(var token: String?) : TokenStore {
  override fun read() = token

  override fun write(token: String?): Boolean {
    this.token = token
    return true
  }
}

internal fun work(id: Int, title: String = "Manga $id", chapters: Int? = null) =
  """{"__typename":"Media","id":$id,"title":{"__typename":"MediaTitle","userPreferred":"$title","english":null,
  "romaji":null,"native":null},"synonyms":[],"coverImage":{"__typename":"MediaCoverImage","large":"c.jpg","extraLarge":"c-xl.jpg","color":null},
  "genres":["Action"],"status":"RELEASING","chapters":$chapters}"""

internal fun entry(
  id: Int,
  status: String = "CURRENT",
  title: String = "Manga $id",
  progress: Int = 5,
  score: Double = 0.0,
  custom: List<String> = emptyList(),
  chapters: Int? = null,
  finished: Int? = null,
  updated: Int = 1,
) =
  """{"__typename":"MediaList","id":${id + 1000},"status":"$status","progress":$progress,"updatedAt":$updated,"createdAt":1,
  "repeat":0,"score":$score,"startedAt":{"__typename":"FuzzyDate","year":2019,"month":null,"day":null},
  "completedAt":{"__typename":"FuzzyDate","year":$finished,"month":null,"day":null},
  "customLists":{${custom.joinToString { "\"$it\":true" }}},"media":${work(id, title, chapters)}}"""

internal fun group(name: String, custom: Boolean, vararg entries: String) =
  """{"__typename":"MediaListGroup","name":"$name","isCustomList":$custom,"entries":[${entries.joinToString()}]}"""

internal fun library(
  vararg groups: String,
  custom: List<String> = emptyList(),
  user: Int = 7,
  scale: String = "POINT_10",
) =
  json(
    200,
    """{"data":{"MediaListCollection":{"__typename":"MediaListCollection","lists":[${groups.joinToString()}],
    "user":{"__typename":"User","id":$user,"mediaListOptions":{"__typename":"MediaListOptions","scoreFormat":"$scale",
    "mangaList":{"__typename":"MediaListTypeOptions","customLists":[${custom.joinToString { "\"$it\"" }}]}}}}}}""",
  )

private val reading = group("Reading", false, entry(1), entry(2))

class LibraryTest {
  private val device = Device()
  private var now = Instant.fromEpochSeconds(1_000_000)
  private var answer: suspend () -> HttpResponse = { library(reading) }
  private var reader: suspend () -> HttpResponse = { viewer() }
  private val aniList = FakeAniList { if (it == "Viewer") reader() else answer() }

  private class App(val session: Session, val library: Library) {
    suspend fun settled() = library.state.first { !it.loading && !it.refreshing }

    fun count(key: String) = library.state.value.lists.first { it.key == key }.count
  }

  private val notes = Notes()
  private val refresh = ListRefresh(Settings(notes), notes)

  private fun TestScope.open(token: String? = "abc"): App {
    val client = AniList(device, aniList)
    val session = Session(MemoryStore(token), "5", client, backgroundScope)
    return App(session, AniListLibrary(client, session, notes, backgroundScope, refresh) { now })
  }

  private fun List<MangaList>.counts() = associate { it.title to it.count }

  @Test
  fun aMangaInTwoGroupsShowsOnce() = runTest {
    val best = entry(1, custom = listOf("Best"))
    answer = {
      library(group("Reading", false, best, entry(2)), group("Split", false, best), group("Best", true, best, best), custom = listOf("Best"))
    }
    val app = open()
    app.settled()
    assertEquals(2, app.count("CURRENT"))
    assertEquals(1, app.count("custom:Best"))
  }

  @Test
  fun aStatusTakesItsEntriesFromAnyGroup() = runTest {
    answer = { library(reading, group("Best", true, entry(3, "PAUSED")), custom = listOf("Best")) }
    val app = open()
    app.settled()
    assertEquals(1, app.count("PAUSED"))
  }

  @Test
  fun listsAndCounts() = runTest {
    answer = { library(reading, group("Completed", false, entry(3, "COMPLETED"))) }
    assertEquals(
      mapOf("Reading" to 2, "Planning" to 0, "Completed" to 1, "Paused" to 0, "Dropped" to 0, "Rereading" to 0),
      open().settled().lists.counts(),
    )
  }

  @Test
  fun customListsKeepTheAccountsOrder() = runTest {
    answer = { library(reading, group("Abcd", true, entry(3, custom = listOf("abcd"))), custom = listOf("zeta", "abcd", "abcd")) }
    val custom = open().settled().lists.drop(6)
    assertEquals(listOf("zeta" to 0, "abcd" to 1), custom.map { it.title to it.count })
    assertEquals("custom:abcd", custom.last().key)
  }

  /** One kept by a version that asked for less. */
  @Test
  fun showsALibraryThatLacksANewField() = runTest {
    open().settled()
    device.forgets("extraLarge")
    answer = { offline() }
    val app = open()
    app.settled()
    assertEquals(2, app.count("CURRENT"))
  }

  @Test
  fun showsTheLastLibraryOffline() = runTest {
    open().settled()
    reader = { offline() }
    answer = { offline() }

    now += 16.minutes
    val app = open()
    val state = app.library.state.first { it.failed }

    assertEquals(2, app.count("CURRENT"))
    assertFalse(state.loading)
  }

  @Test
  fun aFirstLoadOfflineFails() = runTest {
    reader = { offline() }
    val app = open()
    val state = app.library.state.first { it.failed }
    assertTrue(state.lists.isEmpty())
    assertFalse(state.loading || state.refreshing)

    reader = { viewer() }
    app.library.refresh()
    app.library.state.first { it.lists.isNotEmpty() && !it.refreshing }
    assertEquals(2, app.count("CURRENT"))
    assertFalse(app.library.state.value.failed)
  }

  @Test
  fun aChangeWithTheSameCountsIsSeen() = runTest {
    val app = open()
    val before = app.settled()
    fun titles() = app.library.browse("CURRENT", "", null, ListOptions()).map { it.title }
    assertEquals(listOf("Manga 1", "Manga 2"), titles())
    assertEquals(listOf("Action"), app.library.genres("CURRENT"))

    answer = { library(group("Reading", false, entry(1), entry(2, title = "Renamed"))) }
    app.library.refresh().join()

    assertEquals(listOf("Manga 1", "Renamed"), titles())
    assertNotEquals(before, app.library.state.value)
  }

  @Test
  fun aFailedRefreshKeepsTheLists() = runTest {
    val app = open()
    app.settled()
    answer = { json(500, "{}") }
    app.library.refresh().join()
    assertTrue(app.library.state.value.failed)
    assertEquals(2, app.count("CURRENT"))
  }

  @Test
  fun anAnswerWithoutTheListsIsAFailure() = runTest {
    val app = open()
    app.settled()
    answer = { json(200, """{"data":{"MediaListCollection":null},"errors":[{"message":"Internal Server Error","path":["MediaListCollection"]}]}""") }
    app.library.refresh().join()
    assertTrue(app.library.state.value.failed)
    assertEquals(2, app.count("CURRENT"))

    reader = { offline() }
    answer = { offline() }
    now += 16.minutes
    val reopened = open()
    reopened.library.state.first { it.failed }
    assertEquals(2, reopened.count("CURRENT"))
  }

  @Test
  fun signingOutForgetsTheLibrary() = runTest {
    val app = open()
    app.settled()
    app.session.signOut()
    app.library.state.first { it.lists.isEmpty() }

    reader = { viewer(8) }
    answer = { offline() }
    app.session.answer("anipoex://auth#access_token=other&token_type=Bearer")

    assertTrue(app.library.state.first { it.failed }.lists.isEmpty())
  }

  @Test
  fun aRevokedTokenSignsOut() = runTest {
    answer = { refused() }
    val app = open()
    val ended = app.session.state.first { it is SessionState.SignedOut }
    assertEquals("AniList ended this session. Sign in again.", assertIs<SessionState.SignedOut>(ended).problem)
    assertTrue(app.library.state.first { !it.loading }.lists.isEmpty())
  }

  @Test
  fun comingBackSoonAsksNothing() = runTest {
    val app = open()
    app.settled()
    fun asked() = aniList.asked.count { it == "Library" }
    assertEquals(1, asked())

    now += 14.minutes
    app.library.opened()?.join()
    assertEquals(1, asked())

    now += 2.minutes
    app.library.opened()?.join()
    assertEquals(2, asked())
  }

  /** Restarted, too: what is known shows, and nothing is asked. */
  @Test
  fun theListIsAskedForWhenTheUserWants() = runTest {
    fun asked() = aniList.asked.count { it == "Library" }
    open().settled()
    refresh.setMinutes(60)
    now += 59.minutes
    val app = open()
    // In front all along while what the device has is read.
    while (app.library.state.value.loading) {
      app.library.opened()
      yield()
    }
    assertEquals(2, app.count("CURRENT"))
    app.library.opened()?.join()
    assertEquals(1, asked())

    now += 2.minutes
    refresh.setOnOpen(false)
    app.library.opened()?.join()
    assertEquals(1, asked())
    app.library.refresh().join()
    assertEquals(2, asked())
  }

  @Test
  fun aListNeverSeenIsAskedForAnyway() = runTest {
    refresh.setOnOpen(false)
    refresh.done(now)
    val app = open()
    app.settled()
    assertEquals(2, app.count("CURRENT"))
  }

  @Test
  fun signedOutThereIsNothingToLoad() = runTest {
    val state = open(token = null).library.state.value
    assertFalse(state.loading || state.failed)
  }
}
