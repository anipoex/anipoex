package com.anipoex.shared.trackers

import com.anipoex.shared.anilist.offline
import com.anipoex.shared.library.FakeAccount
import com.anipoex.shared.tracking.Day
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.Read
import com.anipoex.shared.tracking.TrackingForm
import com.anipoex.shared.trackers.FakeMangaUpdates.Row
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import okio.IOException

private const val REMOVED = "POST /lists/series/delete [9]"
private val SERIES = Series("9", "Example")

class TrackerTest {
  private val aniList = FakeAccount(emptyList(), listOf(1, 2)).apply { rows.getValue(MANGA).score = 8.0 }
  private val web =
    FakeMangaUpdates().apply {
      rows["9"] = Row(0, 5)
      ratings["9"] = 8.0
    }

  private suspend fun TestScope.open(token: String? = web.token, linked: Boolean = false) =
    TrackedApp(this, aniList, web, token).also {
      if (!linked) it.links.unlink(MANGA)
      it.opened()
    }

  private val TrackedApp.choice
    get() = tracker.choice.value

  private val TrackedApp.options
    get() = choice?.question?.options?.map { it.label }

  /** Until the site's list is read, or why it can't be. */
  private suspend fun TrackedApp.choose(series: Series = SERIES, manga: Int = MANGA) {
    tracker.openSearch(manga, "")
    tracker.pick(series)
    tracker.choice.first { it?.question != null || it?.failed == true }
  }

  private suspend fun TrackedApp.keep(mine: Boolean) {
    tracker.keep(mine)
    tracker.choice.first { it == null || it.failed }
  }

  // Signing in

  @Test
  fun signingInKeepsTheSessionAndNeverThePassword() = test {
    val app = open(token = null)
    app.tracker.signIn("reader", "right")
    runCurrent()
    assertTrue(app.tracker.state.value.signingIn)
    val state = app.tracker.state.first { it.name != null }
    assertEquals("Reader", state.name)
    assertFalse(state.signingIn || state.expired)
    assertEquals("mu-1", app.store.token)
    assertEquals(SiteAccount.State(SiteUser("Reader", 7), "mu-1"), app.account.state.value)
  }

  @Test
  fun aFailedSignInSaysWhy() = test {
    val app = open(token = null)
    suspend fun problem(password: String = "right"): String? {
      app.tracker.signIn("reader", password)
      runCurrent()
      return app.tracker.state.first { !it.signingIn }.problem
    }
    assertEquals("Wrong username or password", problem("wrong"))
    web.answer = { throw IOException("no route") }
    assertEquals("Couldn't reach MangaUpdates", problem())
    web.answer = { status(429, "retry-after" to "600") }
    assertEquals("MangaUpdates is busy. Try again in a minute", problem())
    web.answer = { status(400) }
    testScheduler.advanceTimeBy(600_000)
    assertEquals("Couldn't sign in. Try again later", problem())
    app.tracker.stopSignIn()
    assertNull(app.tracker.state.first { it.problem == null }.name)
  }

  @Test
  fun aClosedSheetKeepsNoSignIn() = test {
    val app = open(token = null)
    val answer = CompletableDeferred<Unit>()
    web.answer = {
      answer.await()
      null
    }
    app.tracker.signIn("reader", "right")
    runCurrent()
    app.tracker.stopSignIn()
    answer.complete(Unit)
    repeat(5) {
      testScheduler.advanceTimeBy(600)
      runCurrent()
    }
    assertEquals("POST /account/logout", web.calls.last())
    assertNull(app.store.token)
    assertNull(app.tracker.state.value.name)
  }

  @Test
  fun signingInAgainAsTheSameKeepsWhatWaits() = test {
    val app = open(linked = true)
    web.token = "mu-2"
    app.read(6)
    app.send()
    assertTrue(app.tracker.state.first { it.expired }.name == "Reader")
    web.answer = { if (it.url.endsWith("/lists/series/9")) throw IOException("no route") else null }
    app.tracker.signIn("READER", "right")
    app.tracker.state.first { !it.expired }
    assertNotNull(app.waiting)
    web.user = "Another"
    app.tracker.signIn("another", "right")
    app.tracker.state.first { it.name == "Another" }
    assertNull(app.waiting)
  }

  @Test
  fun signingOutForgetsItAtOnce() = test {
    val app = open(linked = true)
    app.read(6)
    web.answer = { throw IOException("no route") }
    app.tracker.signOut()
    assertNull(app.store.token)
    assertNull(app.waiting)
    assertNull(app.tracker.state.first { it.name == null }.leaving())
    runCurrent()
    assertEquals("Bearer mu-1", web.asked.last().headers["Authorization"])
    assertEquals("9", app.links[MANGA])
  }

  @Test
  fun signingOutOfAniListSignsOutOfItToo() = test {
    val app = open()
    app.session.signOut()
    app.tracker.state.first { it.name == null }
    assertNull(app.store.token)
  }

  @Test
  fun aSessionAniListEndedKeepsItForThatUser() = test {
    val app = open()
    app.session.refused("abc")
    runCurrent()
    assertEquals("mu-1", app.store.token)
    app.session.settle("x://y#access_token=abc").join()
    app.opened()
    assertEquals("mu-1", app.store.token)
    app.session.refused("abc")
    aniList.user = 8
    app.session.settle("x://y#access_token=abc")
    app.tracker.state.first { it.name == null }
    assertNull(app.store.token)
  }

  // Linking

  @Test
  fun sidesThatSayTheSameOnlyConfirm() = test {
    val app = open()
    app.choose()
    assertEquals("Link to “Example”?", app.choice?.question?.title)
    assertEquals("Your saves of this manga go to your MangaUpdates list too.", app.choice?.question?.text)
    assertEquals(listOf("Link"), app.options)
    assertNull(app.links[MANGA])
    val said = async { app.tracker.linked.first() }
    runCurrent()
    app.keep(mine = true)
    assertEquals("Linked to “Example”", said.await().text)
    assertEquals("9", app.links[MANGA])
    assertNull(app.tracker.search.value)
  }

  @Test
  fun theTwoSidesAreComparedAndTheOneFurtherOnComesFirst() = test {
    val app = open()
    web.ratings.clear()
    app.choose()
    // A side with no score has nothing to lose.
    assertEquals(listOf("Link"), app.options)
    web.ratings["9"] = 7.5
    app.choose()
    assertEquals(
      listOf("Keep this one's (Reading, ch. 5, ★ 8)", "Keep MangaUpdates' (Reading, ch. 5, ★ 7.5)"), app.options,
    )
    assertEquals("It's already on your MangaUpdates list with other values. Keep which?", app.choice?.question?.text)
    web.ratings.clear()
    web.rows["9"] = Row(2, 100)
    app.choose()
    assertEquals(
      listOf("Keep MangaUpdates' (Completed, ch. 100)", "Keep this one's (Reading, ch. 5, ★ 8)"), app.options,
    )
    assertEquals(listOf(false, true), app.choice?.question?.options?.map { it.mine })
    web.rows.clear()
    app.choose()
    assertEquals(listOf("Link"), app.options)
  }

  @Test
  fun whatTheSiteCallsReadingIsStillRereading() = test {
    aniList.rows.getValue(MANGA).status = "REPEATING"
    val app = open()
    app.choose()
    assertEquals(listOf("Link"), app.options)
  }

  @Test
  fun keepingTheirsSavesItHereAndSendsNothingBack() = test {
    web.rows["9"] = Row(2, 100)
    web.ratings["9"] = 9.5
    val app = open()
    app.choose()
    app.keep(mine = false)
    aniList.rows.getValue(MANGA).run { assertEquals(Triple("COMPLETED", 100, 10.0), Triple(status, progress, score)) }
    assertEquals("9", app.links[MANGA])
    assertNull(app.waiting)
    app.send()
    assertEquals(emptyList(), web.writes)
  }

  @Test
  fun aMissingScoreErasesNone() = test {
    web.rows["9"] = Row(0, 9)
    web.ratings.clear()
    val app = open()
    app.choose()
    app.keep(mine = false)
    assertEquals(8.0, aniList.rows.getValue(MANGA).score)
    assertEquals(9, aniList.rows.getValue(MANGA).progress)
  }

  @Test
  fun aMangaOnNoListIsOnlyLinked() = test {
    aniList.rows -= MANGA
    web.rows["9"] = Row(0, 12)
    val app = open()
    app.choose()
    assertEquals(listOf("Link"), app.options)
    app.keep(mine = true)
    assertEquals("9", app.links[MANGA])
    assertNull(app.waiting)
  }

  @Test
  fun aFailedSaveLinksNothing() = test {
    web.rows["9"] = Row(0, 9)
    val app = open()
    app.choose()
    aniList.instead = { _, _ -> offline() }
    app.keep(mine = false)
    assertEquals("Couldn't link it", app.choice?.note)
    assertNull(app.links[MANGA])
    assertEquals(5, app.library.tracking(MANGA)?.progress)
    assertTrue(app.library.settled(MANGA))
  }

  @Test
  fun whatWasReadMeanwhileOutlivesAFailedLink() = test {
    web.rows["9"] = Row(0, 9)
    val app = open()
    app.choose()
    val answer = CompletableDeferred<Unit>()
    aniList.instead = { _, _ ->
      answer.await()
      offline()
    }
    app.tracker.keep(mine = false)
    app.library.state.first { app.library.tracking(MANGA)?.progress == 9 }
    app.library.keepRead(MANGA, Read(12, null, Day(2027, 1, 2)))
    answer.complete(Unit)
    app.tracker.choice.first { it?.failed == true }
    assertNull(app.links[MANGA])
    assertEquals(12, app.library.tracking(MANGA)?.progress)
  }

  @Test
  fun aLinkBeingMadeLeavesAnotherSearchAlone() = test {
    val app = open()
    app.choose()
    val answer = CompletableDeferred<Unit>()
    web.rows["9"] = Row(0, 9)
    app.choose()
    aniList.instead = { _, _ ->
      answer.await()
      null
    }
    app.tracker.keep(mine = false)
    app.tracker.closeChoice()
    app.tracker.openSearch(2, "")
    app.tracker.pick(Series("8", "Another"))
    assertEquals(2, app.choice?.manga)
    assertEquals("Still making the last link. Try again in a moment", app.choice?.note)
    val linked = async { app.tracker.linked.first() }
    runCurrent()
    answer.complete(Unit)
    assertEquals(MANGA, linked.await().manga)
    runCurrent()
    assertEquals(2, app.tracker.search.value?.manga)
    assertNull(app.choice)
  }

  @Test
  fun anotherActionEndsWhatWentWrong() = test {
    val app = open(linked = true)
    val actions = listOf<Tracker.() -> Unit>({ sendNow(MANGA) }, { unlink(MANGA, remove = false) })
    for (act in actions) {
      web.answer = { throw IOException("no route") }
      app.tracker.choose(MANGA, "Example")
      app.tracker.choice.first { it?.failed == true }
      app.tracker.act()
      assertNull(app.choice)
    }
  }

  @Test
  fun keepingThisOnesLowersTheChapterThere() = test {
    web.rows["9"] = Row(2, 100)
    web.ratings["9"] = 9.5
    val app = open()
    app.choose()
    app.keep(mine = true)
    app.send()
    assertEquals(Row(0, 5), web.rows["9"])
    assertEquals(8.0, web.ratings["9"])
  }

  @Test
  fun aChangeStillWaitingStopsTheLink() = test {
    val app = open()
    aniList.instead = { _, _ -> offline() }
    app.read(8)
    app.choose()
    assertEquals("Your last change hasn't reached AniList yet", app.choice?.note)
    assertEquals(emptyList(), web.calls)
  }

  @Test
  fun oneMadeBeforeTheAnswerStopsItToo() = test {
    val app = open()
    app.choose()
    aniList.instead = { _, _ -> offline() }
    app.read(8)
    app.keep(mine = true)
    assertEquals("Your last change hasn't reached AniList yet", app.choice?.note)
    assertNull(app.links[MANGA])
  }

  @Test
  fun oneOnItsWayIsWaitedFor() = test {
    val app = open()
    app.edit { copy(progress = 8) }
    app.choose()
    assertEquals("Keep this one's (Reading, ch. 8, ★ 8)", app.options?.first())
  }

  @Test
  fun aRefusedTokenAsksToSignInAgain() = test {
    val app = open()
    web.token = "mu-2"
    app.choose()
    assertEquals("Sign in to MangaUpdates again", app.choice?.note)
    assertTrue(app.tracker.state.first { it.expired }.name != null)
    web.answer = { status(500) }
    app.account.enter(SiteUser("Reader", 7), "mu-2")
    app.choose()
    assertEquals("Couldn't read your MangaUpdates list", app.choice?.note)
  }

  @Test
  fun anotherSeriesLeavesTheOldOne() = test {
    val app = open(linked = true)
    app.read(6)
    app.choose(Series("8", "Another"))
    app.keep(mine = true)
    app.send()
    assertEquals("8", app.links[MANGA])
    assertEquals(Row(0, 6), web.rows["8"])
    assertEquals(Row(0, 5), web.rows["9"])
  }

  @Test
  fun aDifferentOneIsSettledFromItsRow() = test {
    web.rows["9"] = Row(2, 100)
    aniList.rows -= MANGA
    val app = open(linked = true)
    app.add(1)
    app.send()
    assertEquals(DIFFERS, app.waiting?.error)
    app.tracker.choose(MANGA, "Example")
    app.tracker.choice.first { it?.question != null }
    app.keep(mine = false)
    assertEquals(100, app.library.tracking(MANGA)?.progress)
    assertNull(app.waiting)
    assertEquals(Row(2, 100), web.rows["9"])
  }

  @Test
  fun aClosedQuestionLinksNothing() = test {
    val app = open()
    app.choose()
    app.tracker.closeChoice()
    app.tracker.keep(mine = true)
    runCurrent()
    assertNull(app.links[MANGA])
    assertNull(app.choice)
  }

  // Unlinking

  @Test
  fun unlinkingLeavesTheSitesListOrTakesItOff() = test {
    val app = open(linked = true)
    app.read(6)
    app.tracker.unlink(MANGA, remove = false)
    app.send()
    assertNull(app.links[MANGA])
    assertEquals(emptyList(), web.writes)
    app.links.link(MANGA, "9")
    app.tracker.unlink(MANGA, remove = true)
    assertEquals("Manga 1", app.waiting?.title)
    app.send()
    assertEquals(listOf(REMOVED), web.writes)
    assertEquals(8.0, web.ratings["9"])
  }

  @Test
  fun aRemovalStillWaitingGoesBeforeTheNextLink() = test {
    val app = open(linked = true)
    app.tracker.unlink(MANGA, remove = true)
    web.answer = { if (it.url.endsWith("/delete")) status(500) else null }
    app.choose(Series("8", "Another"))
    assertEquals("The last removal hasn't reached MangaUpdates yet", app.choice?.note)
    web.answer = { null }
    app.choose(Series("8", "Another"))
    assertEquals(listOf("Link"), app.options)
    assertEquals(REMOVED, web.writes.last())
    // And before another manga takes the same series.
    web.rows["9"] = Row(0, 5)
    app.links.link(MANGA, "9")
    app.tracker.unlink(MANGA, remove = true)
    app.choose(manga = 2)
    assertEquals(emptyMap(), web.rows)
  }

  @Test
  fun aRemovalSaysItLeavesTheOtherListToo() = test {
    val app = open(linked = true)
    val note = "It also leaves your MangaUpdates list; your rating there stays."
    assertEquals(note, app.tracker.removalNote(setOf(1)))
    assertEquals(
      "Linked ones also leave your MangaUpdates list; your ratings there stay.", app.tracker.removalNote(setOf(1, 2)),
    )
    assertNull(app.tracker.removalNote(setOf(2)))
    app.tracker.signOut()
    assertNull(app.tracker.removalNote(setOf(1)))
  }

  // Searching

  private val TrackedApp.found
    get() = tracker.search.value!!.found

  private suspend fun TrackedApp.answered() = tracker.search.first { it?.found?.loading == false }!!

  @Test
  fun theSearchOpensWithTheTitleAndGoesOnByPages() = test {
    repeat(30) { web.series["${100 + it}"] = "Example $it" }
    val app = open(linked = true)
    app.tracker.openSearch(MANGA, "Example")
    assertEquals("9", app.tracker.search.value?.linked)
    assertEquals("Example", app.tracker.search.value?.text)
    app.answered()
    assertEquals(25, app.found.items.size)
    app.tracker.more()
    app.answered()
    assertEquals(30, app.found.items.size)
    assertTrue(app.found.ended)
    app.tracker.more()
    assertFalse(app.found.loading)
    app.tracker.closeSearch()
    assertNull(app.tracker.search.value)
  }

  @Test
  fun aPageOfOnlyRepeatsAsksForTheNext() = test {
    web.answer = { request ->
      val page = request.body!!.substringAfter("\"page\":").substringBefore(",").toInt()
      ok("""{"total_hits":75,"results":[{"record":{"series_id":${if (page < 3) 1 else 2},"title":"Example"}}]}""")
    }
    val app = open()
    app.tracker.openSearch(MANGA, "Example")
    app.answered()
    app.tracker.more()
    app.answered()
    assertEquals(listOf("1", "2"), app.found.items.map { it.id })
    assertEquals(3, web.calls.size)
  }

  @Test
  fun aLateAnswerOfAnotherSearchIsDropped() = test {
    web.series += mapOf("1" to "First", "2" to "Second")
    val app = open()
    val slow = CompletableDeferred<Unit>()
    web.answer = {
      if ("First" in it.body.orEmpty()) slow.await()
      null
    }
    app.tracker.openSearch(MANGA, "First")
    runCurrent()
    app.tracker.find("Second ")
    app.answered()
    slow.complete(Unit)
    runCurrent()
    assertEquals(listOf("2"), app.found.items.map { it.id })
  }

  @Test
  fun withNothingToShowItSaysWhy() = test {
    val app = open()
    app.tracker.openSearch(MANGA, " ")
    assertEquals(SearchNote("Search MangaUpdates", "Type a title to find its series."), app.tracker.search.value?.note)
    app.tracker.find("Example")
    assertNull(app.tracker.search.value?.note)
    assertEquals(SearchNote("Nothing on MangaUpdates", "No series match “Example”."), app.answered().note)
    web.answer = { status(500) }
    app.tracker.find("Example")
    assertEquals(SearchNote("Couldn't search MangaUpdates", null, retry = true), app.answered().note)
    web.answer = { status(503, "retry-after" to "600") }
    app.tracker.more(tapped = true)
    assertEquals(SearchNote("MangaUpdates is busy", "Try again in a minute.", retry = true), app.answered().note)
  }
}
