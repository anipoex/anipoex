package com.anipoex.shared.trackers

import com.anipoex.shared.Memory
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.Device
import com.anipoex.shared.anilist.offline
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.library.FakeAccount
import com.anipoex.shared.library.MemoryStore
import com.anipoex.shared.session.Session
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.Notes
import com.anipoex.shared.tracking.ScoreScale
import com.anipoex.shared.tracking.TrackingForm
import com.anipoex.shared.trackers.FakeMangaUpdates.Row
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.testTimeSource
import okio.IOException

private const val MANGA = 1
private const val UPDATE = "POST /lists/series/update"
private const val DELETE = "POST /lists/series/delete"

private fun test(body: suspend TestScope.() -> Unit) = runTest(timeout = 20.seconds, testBody = body)

class SenderTest {
  private val aniList = FakeAccount(emptyList(), listOf(1, 2)).apply { rows.getValue(MANGA).score = 8.0 }
  private val web =
    FakeMangaUpdates().apply {
      rows["9"] = Row(0, 5)
      ratings["9"] = 8.0
    }

  private inner class App(scope: TestScope) {
    private val memory = Memory()
    val account = SiteAccount(MemoryStore(web.token), memory).apply { enter(SiteUser("Reader", 7), web.token) }
    val links = TrackerLinks(memory).apply { link(MANGA, "9") }
    val sends: Sends = Sends(memory, links, { account.state.value.user != null }) { scope.testScheduler.currentTime + 1 }
    private val client = AniList(Device(), aniList.aniList)
    val library =
      AniListLibrary(
        client,
        Session(MemoryStore("abc"), "5", client, scope.backgroundScope),
        Notes(),
        scope.backgroundScope,
        landed = { work, before, after -> sends.landed(work.id, work.title, before, after) },
      )
    val sender =
      Sender(MangaUpdates(PoliteHttp(web, "1", scope.testTimeSource)), account, links, sends, library, scope.backgroundScope)

    val waiting
      get() = sends.waiting.value[MANGA]

    fun edit(manga: Int = MANGA, change: TrackingForm.() -> TrackingForm) =
      (library.tracking(manga) ?: TrackingForm()).let { library.save(manga, it, it.change()) }

    suspend fun save(manga: Int = MANGA, change: TrackingForm.() -> TrackingForm) = assertNotNull(edit(manga, change)).join()

    suspend fun read(chapter: Int) = save { copy(progress = chapter) }

    /** Until AniList has it: the lists it asks for next take longer than the pause before a send. */
    suspend fun remove() {
      library.remove(MANGA)
      sends.waiting.first { it[MANGA]?.remove == true }
    }

    suspend fun add(chapter: Int) {
      library.save(MANGA, TrackingForm(), TrackingForm(ListStatus.Reading, progress = chapter))
      sends.waiting.first { it[MANGA]?.remove == false }
    }

    suspend fun send() = sender.now().join()
  }

  private suspend fun TestScope.open() =
    App(this).also { app -> app.library.state.first { !it.loading && !it.refreshing && it.lists.isNotEmpty() } }

  @Test
  fun aSaveGoesOutFiveSecondsAfterAniListHasIt() = test {
    val app = open()
    val asked = mutableListOf<Long>()
    web.answer = {
      asked += testScheduler.currentTime
      null
    }
    app.read(6)
    val landed = app.waiting!!.at - 1
    app.sends.waiting.first { it.isEmpty() }
    assertEquals(landed + 5_000, asked.first())
    assertEquals(Row(0, 6), web.rows["9"])
    assertNotNull(app.sends.sent.value[MANGA])
  }

  @Test
  fun aRunOfSavesIsOneSend() = test {
    val app = open()
    for (chapter in 6..10) app.edit { copy(progress = chapter) }
    app.sends.sent.first { it.isNotEmpty() }
    app.send()
    assertEquals(Row(0, 10), web.rows["9"])
    assertEquals(1, web.writes.size)
  }

  @Test
  fun itNeverLowersTheChapterButLoweredByHandItDoes() = test {
    web.rows["9"] = Row(0, 50)
    val app = open()
    app.read(6)
    app.send()
    assertEquals(Row(0, 50), web.rows["9"])
    app.read(3)
    app.send()
    assertEquals(Row(0, 3), web.rows["9"])
  }

  @Test
  fun theScoreGoesOnlyWhenItChangedAndNoneClearsIt() = test {
    val app = open()
    app.read(6)
    app.send()
    assertTrue(web.writes.none { "rating" in it })
    app.save { copy(score = 9.0) }
    app.send()
    assertEquals(9.0, web.ratings["9"])
    app.save { copy(score = 0.0) }
    app.send()
    assertEquals(emptyMap(), web.ratings)
  }

  @Test
  fun aMissingSeriesIsAddedAndLeavesWithTheManga() = test {
    web.rows.clear()
    val app = open()
    app.read(6)
    app.send()
    assertEquals(Row(0, 6), web.rows["9"])
    app.remove()
    assertEquals("Manga 1", app.waiting?.title)
    app.send()
    assertEquals(emptyMap(), web.rows)
    assertEquals(8.0, web.ratings["9"])
    assertEquals(emptyMap(), app.sends.sent.value)
  }

  @Test
  fun anAddedOneThatDiffersWaitsForTheUser() = test {
    web.rows["9"] = Row(2, 100)
    aniList.rows -= MANGA
    val app = open()
    app.add(1)
    app.send()
    assertEquals(DIFFERS, app.waiting?.error)
    app.send()
    assertEquals(emptyList(), web.writes)
    // Not its own to remove, either.
    app.library.remove(MANGA)
    app.sends.waiting.first { it.isEmpty() }
    app.send()
    assertEquals(Row(2, 100), web.rows["9"])
    assertNull(app.waiting)
  }

  @Test
  fun itsOwnAddIsNotTakenForTheUsers() = test {
    web.rows.clear()
    aniList.rows -= MANGA
    val app = open()
    app.add(1)
    web.answer = { request ->
      if (request.method == "POST") {
        web.answer = { null }
        app.read(2)
      }
      null
    }
    app.send()
    app.send()
    assertEquals(Row(0, 2), web.rows["9"])
    assertNull(app.waiting)
  }

  @Test
  fun aSaveMadeMeanwhileGoesNext() = test {
    val app = open()
    app.read(6)
    web.answer = { request ->
      if (request.method == "POST") {
        web.answer = { null }
        app.read(7)
      }
      null
    }
    app.sends.waiting.first { it.isEmpty() }
    assertEquals(Row(0, 7), web.rows["9"])
    assertEquals(2, web.writes.size)
  }

  @Test
  fun askedForDuringASendItGoesInTheSameRun() = test {
    val app = open()
    app.links.link(2, "8")
    web.rows["9"] = Row(0, 2)
    web.answer = { request ->
      if (request.method == "POST") {
        web.answer = { null }
        app.sender.now(MANGA)
      }
      null
    }
    app.sender.now(2).join()
    assertEquals(Row(0, 5), web.rows["9"])
  }

  @Test
  fun aRefusalWaitsForRetry() = test {
    val app = open()
    web.answer = { if (it.method == "POST") status(400) else null }
    app.read(6)
    app.send()
    assertEquals("MangaUpdates answered 400", app.waiting?.error)
    assertEquals(emptyMap(), app.sends.sent.value)
    web.answer = { null }
    app.send()
    assertEquals(Row(0, 5), web.rows["9"])
    app.sender.retry(MANGA).join()
    assertEquals(Row(0, 6), web.rows["9"])
  }

  @Test
  fun withNoConnectionOrABrokenSiteItStaysAndIsTriedAgain() = test {
    val app = open()
    for ((chapter, failure) in listOf<Pair<Int, () -> Unit>>(6 to { throw IOException("no route") }, 7 to {})) {
      web.answer = {
        failure()
        status(500)
      }
      app.read(chapter)
      app.send()
      assertNotNull(app.waiting)
      assertNull(app.waiting?.error)
      val failed = testScheduler.currentTime
      web.answer = { null }
      app.sends.waiting.first { it.isEmpty() }
      assertTrue(testScheduler.currentTime - failed >= 60_000)
      assertEquals(Row(0, chapter), web.rows["9"])
    }
  }

  @Test
  fun aRefusedTokenIsForgottenAndTheRestWait() = test {
    val app = open()
    app.links.link(2, "8")
    web.token = "mu-2"
    app.read(6)
    app.save(2) { copy(progress = 6) }
    app.send()
    assertEquals(SiteAccount.State(SiteUser("Reader", 7)), app.account.state.value)
    assertEquals(1, web.asked.size)
    assertEquals(setOf(1, 2), app.sends.waiting.value.keys)
    assertNull(app.waiting?.error)
    app.account.enter(SiteUser("Reader", 7), "mu-2")
    app.sends.waiting.first { it.isEmpty() }
    assertEquals(Row(0, 6), web.rows["9"])
  }

  @Test
  fun aRefusedScoreIsNoReasonToSignOut() = test {
    val app = open()
    web.answer = { if (it.method == "PUT") status(401) else null }
    app.save { copy(score = 9.0) }
    app.send()
    assertEquals("mu-1", app.account.state.value.token)
    assertEquals("MangaUpdates refused the score", app.waiting?.error)
  }

  @Test
  fun unlinkedDiscardedOrSignedOutMeanwhileNothingIsWritten() = test {
    for ((at, drop) in
      listOf<App.() -> Unit>({ links.unlink(MANGA) }, { sends.discard(MANGA) }, { account.leave() }).withIndex()) {
      val app = open()
      app.read(6 + at)
      web.answer = {
        app.drop()
        null
      }
      app.send()
      web.answer = { null }
      assertEquals(emptyList(), web.writes)
      assertEquals(emptyMap(), app.sends.sent.value)
    }
  }

  @Test
  fun whatAniListDoesntHaveYetWaits() = test {
    val app = open()
    app.read(6)
    aniList.instead = { _, _ -> offline() }
    app.read(8)
    app.send()
    assertEquals(emptyList(), web.calls)
    aniList.instead = { _, _ -> null }
    app.library.refresh()
    app.sends.waiting.first { it.isEmpty() }
    assertEquals(Row(0, 8), web.rows["9"])
  }

  @Test
  fun itGoesEvenWhenAniListTookNothingNew() = test {
    val app = open()
    app.read(6)
    aniList.instead = { _, _ -> offline() }
    app.save { copy(lists = listOf("Best")) }
    app.send()
    app.library.discard(MANGA)
    app.sends.waiting.first { it.isEmpty() }
    assertEquals(Row(0, 6), web.rows["9"])
  }

  @Test
  fun addedBackDuringTheReadNothingIsRemoved() = test {
    val app = open()
    app.remove()
    web.answer = {
      web.answer = { null }
      app.add(5)
      null
    }
    app.sends.waiting.first { it.isEmpty() }
    assertTrue(web.writes.none { DELETE in it })
    assertEquals(Row(0, 5), web.rows["9"])
  }

  @Test
  fun anothersListsSendNothing() = test {
    val app = open()
    app.read(6)
    app.account.enter(SiteUser("Another", 8), "mu-1")
    app.send()
    assertEquals(emptyList(), web.calls)
    app.account.enter(SiteUser("Reader", 7), "mu-1")
    app.sends.waiting.first { it.isEmpty() }
    assertEquals(UPDATE, web.writes.single().substringBefore(" ["))
  }

  @Test
  fun sendNowTakesWhatChangedElsewhere() = test {
    val app = open()
    web.rows["9"] = Row(0, 2)
    web.ratings["9"] = 3.0
    val sent = app.sender.now(MANGA)
    assertEquals(setOf(MANGA), app.sender.sending.value)
    sent.join()
    assertEquals(emptySet(), app.sender.sending.value)
    assertEquals(Row(0, 5), web.rows["9"])
    assertEquals(8.0, web.ratings["9"])
    // No score here says nothing of the one there.
    web.ratings["8"] = 3.0
    app.links.link(2, "8")
    app.sender.now(2).join()
    assertEquals(3.0, web.ratings["8"])
  }

  @Test
  fun aRemovalIsTriedAgainAsOne() = test {
    val app = open()
    app.remove()
    web.answer = { status(400) }
    app.send()
    assertNotNull(app.waiting?.error)
    web.answer = { null }
    app.sender.now(MANGA).join()
    assertEquals(emptyMap(), web.rows)
  }

  @Test
  fun aScoreSurvivesEachScale() {
    assertEquals(8.5, ScoreScale.Point100.toTen(85.0))
    assertEquals(7.5, ScoreScale.Point10Decimal.toTen(7.5))
    assertEquals(6.7, ScoreScale.Point3.toTen(2.0))
    assertEquals(0.0, ScoreScale.Point5.toTen(0.0))
    assertEquals(85.0, ScoreScale.Point100.ofTen(8.5))
    assertEquals(8.7, ScoreScale.Point10Decimal.ofTen(8.7))
    assertEquals(9.0, ScoreScale.Point10.ofTen(8.5))
    assertEquals(1.0, ScoreScale.Point3.ofTen(0.5))
    assertEquals(0.0, ScoreScale.Point3.ofTen(0.0))
    for (scale in ScoreScale.entries) for (score in 1..scale.max) assertEquals(score + 0.0, scale.ofTen(scale.toTen(score + 0.0)))
  }
}
