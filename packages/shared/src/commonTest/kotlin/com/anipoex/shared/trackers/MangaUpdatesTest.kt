package com.anipoex.shared.trackers

import com.anipoex.shared.sync.HttpAnswer
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.trackers.SiteProblem.Kind
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.async
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.testTimeSource
import okio.IOException

class MangaUpdatesTest {
  private val web = FakeMangaUpdates()

  private fun TestScope.site() = MangaUpdates(PoliteHttp(web, "1.2.3", testTimeSource))

  @Test
  fun aRequestSaysItIsTheAppAndNobodysName() = runTest {
    site().search("Example", 1)
    val headers = web.asked.single().headers
    assertEquals("anipoex/1.2.3 (+https://github.com/anipoex/anipoex)", headers["User-Agent"])
    assertEquals("application/json", headers["Content-Type"])
    assertNull(headers["Authorization"])
  }

  @Test
  fun requestsAreSpaced() = runTest {
    val site = site()
    val at = mutableListOf<Long>()
    web.answer = {
      at += testScheduler.currentTime
      null
    }
    List(3) { async { site.search("Example", 1) } }.forEach { it.await() }
    assertEquals(listOf(0L, 600L, 1200L), at)
  }

  @Test
  fun aBusyAnswerHoldsThemAllAndTriesOnce() = runTest {
    val site = site()
    web.answer = { status(429, "retry-after" to "7") }
    val first = async { runCatching { site.search("Example", 1) } }
    runCurrent()
    web.answer = { null }
    val second = async { site.search("Another", 1) }
    advanceTimeBy(6_900)
    assertEquals(1, web.asked.size)
    advanceTimeBy(1_000)
    assertEquals(3, web.asked.size)
    assertTrue(first.await().isSuccess)
    second.await()
  }

  @Test
  fun busyTwiceItGivesUp() = runTest {
    // The site's own delay between two updates, which doesn't say how long.
    web.answer = { status(412) }
    assertEquals(Kind.Busy, assertFailsWith<SiteProblem> { site().search("Example", 1) }.kind)
    assertEquals(2, web.asked.size)
    assertEquals(5_000, testScheduler.currentTime)
  }

  @Test
  fun aLongWaitFailsAtOnce() = runTest {
    web.answer = { status(503, "retry-after" to "600") }
    assertEquals(Kind.Busy, assertFailsWith<SiteProblem> { site().search("Example", 1) }.kind)
    assertEquals(1, web.asked.size)
  }

  @Test
  fun eachProblemSaysItsKindAndNothingThatWasSent() = runTest {
    val site = site()
    suspend fun problem(answer: suspend () -> HttpAnswer): SiteProblem {
      web.answer = { answer() }
      return assertFailsWith<SiteProblem> { site.signIn("reader", "secret-1") }
    }
    val said = problem { HttpAnswer(401, emptyMap(), """{"reason":"secret-1"}""") }
    assertEquals(Kind.Auth, said.kind)
    assertFalse("secret-1" in "$said")
    assertEquals(Kind.Failing, problem { status(500) }.kind)
    assertEquals(Kind.Refused, problem { status(400) }.kind)
    assertEquals("MangaUpdates answered 400", problem { status(400) }.message)
    assertEquals(Kind.Offline, problem { throw IOException("no route") }.kind)
    // A Wi-Fi that asks to sign in.
    assertEquals(Kind.Offline, problem { ok("<html>") }.kind)
  }

  @Test
  fun signingInGivesTheSessionAndTheNameAsTheSiteSpellsIt() = runTest {
    val site = site()
    assertEquals(Signed("mu-1", "Reader"), site.signIn("reader", "right"))
    assertEquals("""PUT /account/login {"username":"reader","password":"right"}""", web.writes.single())
    // The name is only for show: the sign-in stands without it.
    web.answer = { if (it.url.endsWith("/profile")) status(500) else null }
    assertEquals(Signed("mu-1", "reader"), site.signIn("reader", "right"))
    site.signOut("mu-1")
    assertEquals("POST /account/logout", web.writes.last())
  }

  @Test
  fun aPostAlwaysHasABody() = runTest {
    // OkHttp refuses one without.
    site().signOut("mu-1")
    assertEquals("", web.asked.single().body)
  }

  @Test
  fun aSearchGivesTheSeriesPageByPage() = runTest {
    repeat(30) { web.series["${55808135203 + it}"] = "Example $it" }
    val page = site().search("Example", 1)
    assertEquals(25, page.series.size)
    assertTrue(page.more)
    val first = Series("55808135203", "Example 0", "https://example.org/55808135203.png", "Manhwa", 2024)
    assertEquals(first, page.series.first())
    assertEquals(
      """POST /series/search {"search":"Example","stype":"title","page":1,"perpage":25}""", web.writes.single(),
    )
    val last = site().search("Example", 2)
    assertEquals(5, last.series.size)
    assertFalse(last.more)
  }

  @Test
  fun aHitWithNoTitleIsLeftOut() = runTest {
    web.answer = {
      ok("""{"total_hits":2,"results":[{"record":{"series_id":1}},{"record":{"series_id":2,"title":"Example"}}]}""")
    }
    assertEquals(listOf(Series("2", "Example")), site().search("Example", 1).series)
  }

  @Test
  fun itsPageIsNamedInBase36() {
    assertEquals("https://www.mangaupdates.com/series/u5gszng", seriesPage("65634027388"))
  }

  @Test
  fun theListChapterAndVolumeAreRead() = runTest {
    val site = site()
    web.rows["9"] = FakeMangaUpdates.Row(0, 12, volume = 2)
    assertEquals(Listed(0, ListStatus.Reading, 12, volume = 2), site.read("mu-1", "9"))
    assertNull(site.read("mu-1", "8"))
    // A list the user made, of the on hold kind.
    web.rows["9"] = FakeMangaUpdates.Row(101, 3, kind = "hold")
    assertEquals(Listed(101, ListStatus.Paused, 3), site.read("mu-1", "9"))
    web.answer = { status(500) }
    assertFailsWith<SiteProblem> { site.read("mu-1", "9") }
    assertFailsWith<IllegalArgumentException> { site.read("mu-1", "../x") }
  }

  @Test
  fun eachStatusHasItsList() = runTest {
    val site = site()
    val kinds = listOf("read", "wish", "complete", "hold", "unfinished", "read")
    for ((status, kind) in ListStatus.entries.zip(kinds)) {
      web.rows.clear()
      site.save("mu-1", "9", status, 1, null)
      assertEquals(kind, web.rows.getValue("9").kind)
      val back = if (status == ListStatus.Rereading) ListStatus.Reading else status
      assertEquals(back, site.read("mu-1", "9")?.status)
      assertEquals(back, status.onSite)
    }
  }

  @Test
  fun aSaveAddsMovesOrDoesNothing() = runTest {
    val site = site()
    site.save("mu-1", "9", ListStatus.Planning, 0, null)
    assertEquals("""POST /lists/series [{"series":{"id":9},"list_id":1,"status":{"chapter":0}}]""", web.writes.last())
    site.save("mu-1", "9", ListStatus.Completed, 6, Listed(0, ListStatus.Reading, 5, volume = 2))
    assertEquals(
      """POST /lists/series/update [{"series":{"id":9},"list_id":2,"status":{"chapter":6,"volume":2}}]""",
      web.writes.last(),
    )
    web.rows["9"] = FakeMangaUpdates.Row(101, 5, kind = "read")
    site.save("mu-1", "9", ListStatus.Rereading, 6, Listed(101, ListStatus.Reading, 5))
    assertEquals(FakeMangaUpdates.Row(101, 6, kind = "read"), web.rows["9"])
    web.asked.clear()
    site.save("mu-1", "9", ListStatus.Reading, 6, Listed(101, ListStatus.Reading, 6))
    assertEquals(emptyList(), web.calls)
  }

  @Test
  fun aRemovalLeavesTheRating() = runTest {
    web.rows["9"] = FakeMangaUpdates.Row(0, 12)
    web.ratings["9"] = 8.0
    site().remove("mu-1", "9")
    assertEquals(listOf("POST /lists/series/delete [9]"), web.writes)
    assertEquals(emptyMap(), web.rows)
    assertEquals(8.0, site().rating("mu-1", "9"))
  }

  @Test
  fun aRatingIsSetAndNoneClearsIt() = runTest {
    val site = site()
    assertEquals(0.0, site.rating("mu-1", "9"))
    site.rate("mu-1", "9", 8.5)
    assertEquals(8.5, site.rating("mu-1", "9"))
    site.rate("mu-1", "9", 0.0)
    assertEquals(emptyMap(), web.ratings)
    // None was there.
    site.rate("mu-1", "9", 0.0)
    web.answer = { status(404) }
    assertFailsWith<SiteProblem> { site.rate("mu-1", "9", 5.0) }
  }
}
