package com.anipoex.shared.library

import com.anipoex.shared.Settings
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.Device
import com.anipoex.shared.anilist.FakeAniList
import com.anipoex.shared.anilist.graphql.KnownMangaQuery
import com.anipoex.shared.anilist.json
import com.anipoex.shared.anilist.offline
import com.anipoex.shared.anilist.refused
import com.anipoex.shared.anilist.viewer
import com.anipoex.shared.session.Session
import com.anipoex.shared.settings.ListRefresh
import com.anipoex.shared.tracking.Day
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.Notes
import com.anipoex.shared.tracking.ScoreScale
import com.anipoex.shared.tracking.TrackingForm
import com.apollographql.apollo.api.http.HttpHeader
import com.apollographql.apollo.api.http.HttpResponse
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.currentTime
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest

private const val SAVE = "SaveTracking"
private const val DELETE = "DeleteTracking"
private const val LISTS = "SetCustomLists"

private fun saved(entry: String) = json(200, """{"data":{"SaveMediaListEntry":$entry}}""")

private fun deleted() = json(200, """{"data":{"DeleteMediaListEntry":{"__typename":"Deleted","deleted":true}}}""")

private fun invalid(status: Int = 400) = json(status, """{"data":null,"errors":[{"message":"validation","status":$status}]}""")

/** A change never sent is tried for ever: a broken one must not hold the suite. */
private fun test(body: suspend TestScope.() -> Unit) = runTest(timeout = 10.seconds, testBody = body)

class SaveTest {
  private val device = Device()
  private val notes = Notes()
  private var user = 7
  private var lists: suspend () -> HttpResponse = { library(group("Reading", false, entry(1), entry(2)), custom = listOf("Best")) }
  private var save: suspend () -> HttpResponse = { offline() }
  private var delete: suspend () -> HttpResponse = { deleted() }
  private var setLists: suspend () -> HttpResponse = { json(200, """{"data":{"UpdateUser":{"__typename":"User","id":7}}}""") }
  private val aniList = FakeAniList {
    when (it) {
      "Viewer" -> viewer(user)
      "Library" -> lists()
      "KnownManga" -> json(200, """{"data":{"Media":${work(9)}}}""")
      SAVE -> save()
      DELETE -> delete()
      LISTS -> setLists()
      else -> error(it)
    }
  }

  private inner class App(val session: Session, val library: Library, val client: AniList) {
    suspend fun settled() = library.state.first { !it.loading && !it.refreshing && it.lists.isNotEmpty() }

    fun counts() = library.state.value.lists.filter { it.count > 0 }.associate { it.title to it.count }

    fun form(manga: Int = 1) = library.tracking(manga)

    fun edit(manga: Int = 1, change: TrackingForm.() -> TrackingForm) =
      (form(manga) ?: TrackingForm()).let { library.save(manga, it, it.change()) }

    fun refused() = library.state.value.waiting.map { it.refused }
  }

  private fun TestScope.open(): App {
    val client = AniList(device, aniList)
    val session = Session(MemoryStore("abc"), "5", client, backgroundScope)
    return App(session, AniListLibrary(client, session, notes, backgroundScope), client)
  }

  private fun times(operation: String) = aniList.asked.count { it == operation }

  private fun sent() = aniList.variables[SAVE]!!.mapValues { it.value.toString() }

  @Test
  fun aSaveShowsBeforeItIsSent() = test {
    val app = open().apply { settled() }
    val answer = CompletableDeferred<HttpResponse>()
    save = { answer.await() }

    val job = app.edit { copy(status = ListStatus.Paused) }!!
    assertEquals(mapOf("Reading" to 1, "Paused" to 1), app.counts())
    assertTrue(app.library.state.value.waiting.isEmpty(), "on its way, not waiting")

    answer.complete(saved(entry(1, "PAUSED")))
    job.join()
    assertEquals(mapOf("Reading" to 1, "Paused" to 1), app.counts())
    assertTrue(app.library.state.value.waiting.isEmpty())
    assertEquals(1, times("Library"), "nothing to ask again")
  }

  @Test
  fun onlyTheChangedFieldsAreSent() = test {
    val app = open().apply { settled() }
    assertEquals(ScoreScale.Point10, app.library.state.value.scale)
    save = { saved(entry(1, score = 8.0)) }
    app.edit { copy(score = 8.0) }!!.join()
    assertEquals(mapOf("id" to "1001", "mediaId" to "1", "score" to "8.0"), sent())
    assertEquals(8.0, app.form()?.score)

    app.edit { copy(startedAt = Day(2025, 6, 10), completedAt = null) }!!.join()
    assertEquals("""{"day":10,"month":6,"year":2025}""", sent()["startedAt"])
    assertFalse("completedAt" in sent())
    assertNull(app.edit { this }, "nothing changed")
  }

  @Test
  fun aSavedChangeOpensOffline() = test {
    val app = open().apply { settled() }
    save = { saved(entry(1, "PAUSED", progress = 9)) }
    app.edit { copy(status = ListStatus.Paused, progress = 9) }!!.join()

    lists = { offline() }
    val reopened = open()
    reopened.settled()
    assertEquals(9, reopened.form()?.progress)
    assertEquals(mapOf("Reading" to 1, "Paused" to 1), reopened.counts())
  }

  @Test
  fun aSaveOfflineWaitsAndGoesOutLater() = test {
    val app = open().apply { settled() }
    app.edit { copy(progress = 6) }!!.join()
    assertEquals(6, app.form()?.progress)
    assertEquals(listOf(false), app.refused())
    app.session.signOut()
    app.library.state.first { it.lists.isEmpty() }

    save = { saved(entry(1, progress = 6)) }
    val before = times(SAVE)
    val reopened = open()
    reopened.library.state.first { it.lists.isNotEmpty() && it.waiting.isEmpty() }
    assertEquals(before + 1, times(SAVE))
    assertEquals("6", sent()["progress"])
  }

  @Test
  fun aSaveWaitsOnceItsFirstSendFails() = test {
    val app = open().apply { settled() }
    val answer = CompletableDeferred<HttpResponse>()
    save = { answer.await() }
    val first = app.edit { copy(status = ListStatus.Paused) }!!
    val second = app.edit { copy(progress = 9) }!!
    assertEquals(emptyList(), app.refused(), "written over one on its way")

    save = { offline() }
    answer.complete(HttpResponse.Builder(500).build())
    first.join()
    assertEquals(listOf(Waiting(1, "Manga 1", false, "Paused · Chapter 5 → 9")), app.library.state.value.waiting)
    second.join()
    // Edited again, it still waits.
    app.edit { copy(progress = 10) }
    assertEquals(listOf(false), app.refused())
  }

  @Test
  fun aWaitingChangeIsTriedAgainAlone() = test {
    val app = open().apply { settled() }
    app.edit { copy(progress = 6) }!!.join()
    save = { saved(entry(1, progress = 6)) }
    app.library.state.first { it.waiting.isEmpty() }
    assertEquals(60_000, currentTime)
  }

  @Test
  fun aRateLimitWaits() = test {
    val app = open().apply { settled() }
    save = { HttpResponse.Builder(429).headers(listOf(HttpHeader("Retry-After", "17"))).build() }
    app.edit { copy(progress = 6) }!!.join()
    assertEquals(listOf(false), app.refused())
    save = { saved(entry(1, progress = 6)) }
    app.library.state.first { it.waiting.isEmpty() }
    assertEquals(17_000, currentTime)
  }

  @Test
  fun aRefusedSaveGoesBack() = test {
    val app = open().apply { settled() }
    save = { invalid() }
    val problem = async { app.library.problems.first() }
    runCurrent()
    app.edit { copy(status = ListStatus.Paused) }!!.join()
    assertEquals("Couldn't save your changes", problem.await())
    assertEquals(mapOf("Reading" to 2), app.counts())
    assertTrue(app.library.state.value.waiting.isEmpty())
  }

  @Test
  fun anErrorWithoutAnswerIsARefusalToo() = test {
    val app = open().apply { settled() }
    save = { json(200, """{"data":{"SaveMediaListEntry":null},"errors":[{"message":"validation","path":["SaveMediaListEntry"]}]}""") }
    app.edit { copy(progress = 6) }!!.join()
    assertEquals(5, app.form()?.progress)
    assertTrue(app.library.state.value.waiting.isEmpty())
  }

  @Test
  fun aLateRefusalWaitsForTheUser() = test {
    val app = open().apply { settled() }
    app.edit { copy(progress = 6) }!!.join()
    save = { invalid() }
    app.library.refresh().join()
    assertEquals(listOf(true), app.refused())
    assertEquals(6, app.form()?.progress)

    val tries = times(SAVE)
    app.library.refresh().join()
    assertEquals(tries, times(SAVE), "not again on its own")

    save = { saved(entry(1, progress = 6)) }
    app.library.retry(1)!!.join()
    assertTrue(app.refused().isEmpty())

    save = { offline() }
    app.edit { copy(progress = 7) }!!.join()
    app.library.discard(1)
    assertEquals(6, app.form()?.progress)
  }

  @Test
  fun anEditToAnEntryDeletedElsewhereIsDropped() = test {
    val app = open().apply { settled() }
    app.edit { copy(progress = 6) }!!.join()
    val tries = times(SAVE)
    lists = { library(group("Reading", false, entry(2))) }
    app.library.refresh().join()
    assertEquals(tries, times(SAVE))
    assertNull(app.form())
    assertTrue(app.library.state.value.waiting.isEmpty())
  }

  @Test
  fun aChangeMadeElsewhereStays() = test {
    val app = open().apply { settled() }
    app.edit { copy(score = 8.0) }!!.join()
    lists = { library(group("Reading", false, entry(1, progress = 30))) }
    save = { saved(entry(1, progress = 30, score = 8.0)) }
    app.library.refresh().join()
    assertEquals(setOf("id", "mediaId", "score"), sent().keys)
    assertEquals(30, app.form()?.progress)
  }

  @Test
  fun aRefreshDoesNotUndoAChangeOnItsWay() = test {
    val app = open().apply { settled() }
    val answer = CompletableDeferred<HttpResponse>()
    lists = { answer.await() }
    save = { saved(entry(1, progress = 6)) }
    val refresh = app.library.refresh()
    runCurrent()
    val job = app.edit { copy(progress = 6) }!!
    answer.complete(library(group("Reading", false, entry(1), entry(2))))
    refresh.join()
    assertEquals(6, app.form()?.progress)
    job.join()
    assertEquals(6, app.form()?.progress)
    assertEquals(1, times(SAVE))
  }

  @Test
  fun aSecondEditWhileSendingGoesOutToo() = test {
    val app = open().apply { settled() }
    val answer = CompletableDeferred<HttpResponse>()
    val sending = CompletableDeferred<Unit>()
    save = {
      sending.complete(Unit)
      answer.await()
    }
    app.edit { copy(progress = 6) }
    // Requests leave on another thread, which `runCurrent` does not wait for.
    sending.await()
    val second = app.edit { copy(score = 9.0) }!!
    save = { saved(entry(1, progress = 6, score = 9.0)) }
    answer.complete(saved(entry(1, progress = 6)))
    second.join()
    assertEquals(mapOf("id" to "1001", "mediaId" to "1", "score" to "9.0"), sent())
    assertEquals(6 to 9.0, app.form()?.run { progress to score })
    assertTrue(app.library.state.value.waiting.isEmpty())
  }

  @Test
  fun removingTakesItOutOfEveryList() = test {
    lists = { library(group("Reading", false, entry(1, custom = listOf("Best")), entry(2)), custom = listOf("Best")) }
    val app = open().apply { settled() }
    assertEquals(mapOf("Reading" to 2, "Best" to 1), app.counts())
    lists = { library(group("Reading", false, entry(2)), custom = listOf("Best")) }

    val job = app.library.remove(1)!!
    assertEquals(mapOf("Reading" to 1), app.counts())
    job.join()
    assertEquals("1001", aniList.variables[DELETE]!!["id"].toString())
    assertEquals(mapOf("Reading" to 1), app.counts())

    lists = { offline() }
    val reopened = open()
    reopened.settled()
    assertEquals(mapOf("Reading" to 1), reopened.counts(), "nor does it come back offline")
  }

  /** The device's copy still has it, so the next start can't trust that copy. */
  @Test
  fun aRemovalItCouldntAskAfterStaysRemoved() = test {
    ListRefresh(Settings(notes), notes).setOnOpen(false)
    val app = open().apply { settled() }
    lists = { offline() }
    app.library.remove(1)!!.join()

    lists = { library(group("Reading", false, entry(2))) }
    val again = open()
    again.library.state.first { again.counts() == mapOf("Reading" to 1) }
  }

  @Test
  fun removingWhatIsAlreadyGoneWorks() = test {
    val app = open().apply { settled() }
    lists = { library(group("Reading", false, entry(2))) }
    delete = { invalid(404) }
    app.library.remove(1)!!.join()
    assertEquals(mapOf("Reading" to 1), app.counts())
    assertTrue(app.library.state.value.waiting.isEmpty())
  }

  @Test
  fun addingShowsAtOnceEvenAfterARestart() = test {
    val app = open().apply { settled() }
    app.client.client.query(KnownMangaQuery(9)).execute()
    app.edit(9) { copy(status = ListStatus.Planning) }!!.join()
    assertEquals(mapOf("Reading" to 2, "Planning" to 1), app.counts())

    val reopened = open()
    reopened.library.state.first { it.lists.isNotEmpty() }
    assertEquals("Manga 9", reopened.library.browse("PLANNING", "", null, ListOptions()).single().title)

    lists = { library(group("Reading", false, entry(1), entry(2)), group("Planning", false, entry(9, "PLANNING"))) }
    save = { saved(entry(9, "PLANNING", progress = 0)) }
    app.library.refresh().join()
    assertEquals(mapOf("mediaId" to "9", "status" to "\"PLANNING\""), sent())
    assertEquals(mapOf("Reading" to 2, "Planning" to 1), app.counts())
  }

  @Test
  fun removingWhatIsBeingAddedDeletesIt() = test {
    val app = open().apply { settled() }
    app.client.client.query(KnownMangaQuery(9)).execute()
    val answer = CompletableDeferred<HttpResponse>()
    val asked = CompletableDeferred<Unit>()
    save = {
      asked.complete(Unit)
      answer.await()
    }
    app.edit(9) { copy(status = ListStatus.Planning) }
    asked.await()
    val removal = app.library.remove(9)!!
    lists = {
      val planning = if (DELETE in aniList.asked) emptyArray() else arrayOf(entry(9, "PLANNING"))
      library(group("All", false, entry(1), entry(2), *planning))
    }
    answer.complete(saved(entry(9, "PLANNING")))
    removal.join()
    assertEquals("1009", aniList.variables[DELETE]!!["id"].toString())
    assertEquals(mapOf("Reading" to 2), app.counts())
  }

  @Test
  fun removingAWaitingAddOnItsWayDeletesIt() = test {
    val app = open().apply { settled() }
    app.client.client.query(KnownMangaQuery(9)).execute()
    app.edit(9) { copy(status = ListStatus.Planning) }!!.join()
    val answer = CompletableDeferred<HttpResponse>()
    val asked = CompletableDeferred<Unit>()
    save = {
      asked.complete(Unit)
      answer.await()
    }
    app.library.refresh()
    asked.await()
    val removal = app.library.remove(9)!!
    lists = { library(group("All", false, entry(1), entry(2), entry(9, "PLANNING"))) }
    answer.complete(saved(entry(9, "PLANNING")))
    removal.join()
    assertEquals("1009", aniList.variables[DELETE]?.get("id")?.toString())
  }

  @Test
  fun removingAnAddThatNeverWentOutLeavesNothing() = test {
    val app = open().apply { settled() }
    app.client.client.query(KnownMangaQuery(9)).execute()
    app.edit(9) { copy(status = ListStatus.Planning) }!!.join()
    app.library.remove(9)!!.join()
    assertEquals(mapOf("Reading" to 2), app.counts())
    assertTrue(app.library.state.value.waiting.isEmpty())
    assertEquals(0, times(DELETE))
  }

  @Test
  fun aRefusalKeepsWhatCameAfterIt() = test {
    val app = open().apply { settled() }
    val answer = CompletableDeferred<HttpResponse>()
    val asked = CompletableDeferred<Unit>()
    save = {
      asked.complete(Unit)
      answer.await()
    }
    app.edit { copy(progress = 6) }
    asked.await()
    val removal = app.library.remove(1)!!
    answer.complete(invalid())
    removal.join()
    assertEquals("1001", aniList.variables[DELETE]?.get("id")?.toString())
  }

  @Test
  fun customListsFollowTheEntry() = test {
    val app = open().apply { settled() }
    save = { saved(entry(1, custom = listOf("Best"))) }
    app.edit { copy(lists = listOf("Best")) }!!.join()
    assertEquals("""["Best"]""", sent()["customLists"])
    assertEquals(mapOf("Reading" to 2, "Best" to 1), app.counts())
  }

  @Test
  fun withoutTheListsAWaitingChangeStays() = test {
    val app = open().apply { settled() }
    app.edit { copy(progress = 6) }!!.join()
    app.session.signOut()
    app.library.state.first { it.lists.isEmpty() }
    lists = { offline() }
    val reopened = open()
    reopened.library.state.first { it.failed }
    assertNull(reopened.library.retry(1))
    assertEquals(listOf(false), reopened.refused())
  }

  @Test
  fun anotherAccountNeverGetsAPendingChange() = test {
    val app = open().apply { settled() }
    app.edit { copy(progress = 6) }!!.join()
    val tries = times(SAVE)
    app.session.signOut()
    app.library.state.first { it.lists.isEmpty() }
    user = 8
    app.session.answer("anipoex://auth#access_token=other&token_type=Bearer")
    val state = app.library.state.first { it.lists.isNotEmpty() && !it.refreshing }
    assertTrue(state.waiting.isEmpty())
    assertEquals(5, app.form()?.progress)
    assertEquals(tries, times(SAVE))
  }

  @Test
  fun aNewListGoesAfterTheOnesAniListHasNow() = test {
    val app = open().apply { settled() }
    // Made on another device since, one of them twice.
    lists = { library(group("Reading", false, entry(1)), custom = listOf("Best", "Other", "Other")) }
    setLists = {
      lists = { library(group("Reading", false, entry(1, custom = listOf("New"))), custom = listOf("Best", "Other", "Other", "New")) }
      json(200, """{"data":{"UpdateUser":{"__typename":"User","id":7}}}""")
    }
    assertNull(app.library.createList(" New "))
    assertEquals("""["Best","Other","Other","New"]""", aniList.variables[LISTS]?.get("names").toString())
    assertEquals(listOf("Best", "Other", "New"), app.library.state.value.names)

    save = { saved(entry(1, custom = listOf("New"))) }
    app.library.refresh().join()
    assertEquals(listOf("New"), app.form()?.lists, "a deleted list's manga come back in it")
  }

  @Test
  fun aNameTheAccountHasIsNotSent() = test {
    val app = open().apply { settled() }
    assertEquals("You already have this list", app.library.createList("best "))
    assertEquals("Enter a name", app.library.createList("  "))
    assertEquals(0, times(LISTS))
  }

  @Test
  fun aListIsNotMadeFromOldNames() = test {
    val app = open().apply { settled() }
    lists = { offline() }
    assertEquals("Couldn't create the list", app.library.createList("New"))
    assertEquals(0, times(LISTS))
    assertEquals(listOf("Best"), app.library.state.value.names)
  }

  @Test
  fun aListAniListTurnsDownIsSaid() = test {
    val app = open().apply { settled() }
    for (answer in listOf<suspend () -> HttpResponse>({ invalid() }, { offline() })) {
      setLists = answer
      assertEquals("Couldn't create the list", app.library.createList("New"))
      assertEquals(listOf("Best"), app.library.state.value.names)
    }
  }

  @Test
  fun aSessionThatEndsMeanwhileStillAnswers() = test {
    val app = open().apply { settled() }
    setLists = { refused() }
    assertEquals("Couldn't create the list", app.library.createList("New"))
    app.library.state.first { it.names.isEmpty() }

    val other = open().apply { settled() }
    val asked = CompletableDeferred<Unit>()
    setLists = {
      asked.complete(Unit)
      awaitCancellation()
    }
    val answer = async { other.library.createList("New") }
    asked.await()
    other.session.signOut()
    assertEquals("Couldn't create the list", answer.await())
  }
}
