package com.anipoex.shared.stats

import com.anipoex.shared.Memory
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.Device
import com.anipoex.shared.anilist.FakeAniList
import com.anipoex.shared.anilist.json
import com.anipoex.shared.anilist.offline
import com.anipoex.shared.anilist.viewer
import com.anipoex.shared.home.DAYS
import com.anipoex.shared.home.LoggedRead
import com.anipoex.shared.home.ReadingLog
import com.anipoex.shared.home.Readings
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.library.MemoryStore
import com.anipoex.shared.library.entry
import com.anipoex.shared.library.group
import com.anipoex.shared.library.library
import com.anipoex.shared.session.Session
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.Notes
import com.anipoex.shared.tracking.localDay
import com.apollographql.apollo.api.http.HttpResponse
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.days
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlin.time.Instant
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive

private const val DAY = 86_400L

class StatsTest {
  /** Noon in the device's own zone, so a day more or less is always another day. */
  private var now =
    generateSequence(1_800_000_000L) { it + 3600 }
      .first { at -> localDay(at - 11 * 3600) == localDay(at) && localDay(at - 13 * 3600) != localDay(at) }
      .let(Instant::fromEpochSeconds)

  /** AniList gives fifty at a time. */
  private var size = 50

  /** Days ago. */
  private var reads = listOf(0, 1, 2, 20)
  private var genres: () -> HttpResponse = { read() }
  private var activities: suspend (since: Int, until: Int) -> HttpResponse = ::logged
  private var lists: () -> HttpResponse = {
    library(
      group("Reading", false, entry(1, progress = 12, updated = ago(1.hours)), entry(2, updated = 5)),
      group("Completed", false, entry(3, "COMPLETED", updated = ago(3.days))),
    )
  }
  private val aniList =
    FakeAniList {
      when (it) {
        "Viewer" -> viewer()
        "Library" -> lists()
        else -> error(it)
      }
    }
  private val saved = Memory()

  init {
    aniList.instead = { operation, sent ->
      when (operation) {
        "ReadingActivity" ->
          activities(sent.getValue("since").jsonPrimitive.int, sent.getValue("until").jsonPrimitive.int)
        "ReadingGenres" -> genres()
        else -> null
      }
    }
  }

  private fun ago(time: kotlin.time.Duration) = (now - time).epochSeconds.toInt()

  private fun logged(since: Int, until: Int): HttpResponse {
    val there = reads.map { it to ago(it.days) }.filter { (_, at) -> at in since + 1..<until }
    return json(
      200,
      """{"data":{"Page":{"__typename":"Page","pageInfo":{"__typename":"PageInfo","hasNextPage":${there.size > size}},"activities":[${
        there.take(size).joinToString { (_, at) ->
          """{"__typename":"ListActivity","id":${at / 3600},"status":"read chapter","progress":"1 - 2","createdAt":$at}"""
        }
      }]}}}""",
    )
  }

  private fun read(total: String = "2000", vararg read: Pair<String, Int> = arrayOf("Drama" to 1500, "Action" to 300)) =
    json(
      200,
      """{"data":{"User":{"__typename":"User","id":7,"statistics":{"__typename":"UserStatisticTypes","manga":{
        "__typename":"UserStatistics","chaptersRead":$total,"genres":[${
        read.joinToString { (name, count) -> """{"__typename":"UserGenreStatistic","genre":"$name","chaptersRead":$count}""" }
      }]}}}}}""",
    )

  private class App(val stats: Stats, val readings: Readings, val session: Session)

  private fun TestScope.open(): App {
    val client = AniList(Device(), aniList)
    val session = Session(MemoryStore("abc"), "5", client, backgroundScope)
    val library = AniListLibrary(client, session, Notes(), backgroundScope)
    val readings = Readings(client, saved) { now }
    val stats = AniListStats(client, session, library, readings, saved, backgroundScope) { now }
    // As a page that shows them does.
    backgroundScope.launch { stats.state.collect {} }
    return App(stats, readings, session)
  }

  private fun test(body: suspend TestScope.() -> Unit) = runTest(timeout = 20.seconds, testBody = body)

  private fun times(operation: String) = aniList.asked.count { it == operation }

  private suspend fun App.whole() = stats.state.first { it.stats != null && it.genres != null && it.recent != null }

  @Test
  fun everythingIsThere() = test {
    val app = open()
    app.stats.opened()
    val state = app.whole()
    val kpis = state.stats!!.kpis.associateBy { it.kind }
    assertEquals("6", kpis[KpiKind.Chapters]?.value)
    val streak = kpis.getValue(KpiKind.Streak)
    assertEquals(listOf("3", "days", "Best 3"), listOf(streak.value, streak.unit, streak.note))
    assertEquals("Streak: 3 days, best 3. Read on 3 of the last 14 days", streak.spoken)
    assertEquals(
      listOf(
        GenreShare("Drama", "1,500 ch", 1.0, "75% of chapters", "Drama: 1,500 chapters, 75% of chapters"),
        GenreShare("Action", "300 ch", 0.2, "15% of chapters", "Action: 300 chapters, 15% of chapters"),
      ),
      state.genres,
    )
    assertEquals(listOf(1, 3, 2), state.recent?.map { it.manga })
    val (first, second) = state.recent!!
    assertEquals("Ch. 12 · 1h ago" to ListStatus.Reading, first.detail to first.status)
    assertTrue(first.spoken.endsWith(", Reading, chapter 12, 1 hour ago"), first.spoken)
    assertEquals(localDay(ago(3.days).toLong()).label.substringBefore(","), second.detail.substringAfter(" · "))
    assertEquals("https://anilist.co/user/Reader/stats/manga/overview", state.page)
    assertEquals("3 days", app.stats.label.first { it.isNotEmpty() })
    app.stats.show(Period.Month)
    assertEquals("8", app.stats.state.first { it.period == Period.Month }.stats?.kpis?.first()?.value)
  }

  @Test
  fun aMonthWaitsForItsDays() {
    val log = ReadingLog(7, now.epochSeconds - 20 * DAY, 0, listOf(LoggedRead(1, now.epochSeconds, 2)))
    assertNull(log.stats(now.epochSeconds, Period.Month))
    val week = assertNotNull(log.stats(now.epochSeconds, Period.Week))
    assertNull(week.kpis.first { it.kind == KpiKind.Streak }.note, "the best isn't known yet")
  }

  @Test
  fun homeAndStatsShareWhatTheyAsk() = test {
    val app = open()
    app.session.state.first { app.session.viewer != null }
    app.readings.refresh("abc", 7, DAYS)
    app.stats.opened()
    app.whole()
    val asked = times("ReadingActivity")
    // Within ten minutes nothing is asked again, by one or the other.
    app.readings.refresh("abc", 7, DAYS)
    now += 9.minutes
    app.stats.opened()
    app.stats.state.first { !it.failed }
    app.readings.refresh("abc", 7, DAYS)
    assertEquals(asked, times("ReadingActivity"))
    now += 2.minutes
    app.readings.refresh("abc", 7, DAYS)
    assertTrue(times("ReadingActivity") > asked)
  }

  /** The card's few days are enough for it, not for these. */
  @Test
  fun homesDaysAreNotTakenForAll() = test {
    size = 5
    reads = (0..70 step 2).toList()
    val app = open()
    app.session.state.first { app.session.viewer != null }
    app.readings.refresh("abc", 7, DAYS)
    app.stats.show(Period.Month)
    app.stats.opened()
    val month = app.stats.state.first { it.period == Period.Month && it.stats != null }.stats
    assertEquals("28", month?.kpis?.first()?.value)
  }

  @Test
  fun genresAreAskedForTwiceADay() = test {
    open().run {
      stats.opened()
      whole()
    }
    now += 11.hours
    val app = open()
    app.stats.opened()
    app.whole()
    app.readings.state.first { it?.at == now.epochSeconds }
    assertEquals(1, times("ReadingGenres"))
    now += 2.hours
    val later = open()
    genres = { read("0") }
    later.stats.opened()
    later.stats.state.first { it.genres?.first()?.share == null && it.genres != null }
    assertEquals(2, times("ReadingGenres"))
  }

  @Test
  fun aFailureKeepsWhatIsKnown() = test {
    open().run {
      stats.opened()
      whole()
    }
    now += 1.days
    activities = { _, _ -> offline() }
    val app = open()
    app.stats.opened()
    val state = app.stats.state.first { it.failed && it.recent != null }
    assertEquals("6", state.stats?.kpis?.first()?.value)
    assertEquals(2, state.genres?.size)
    assertEquals("Couldn't update your stats", state.notice)
    activities = ::logged
    reads = listOf(0, 1, 2, 3, 20)
    app.stats.retry()
    val fresh = app.stats.state.first { !it.failed && it.stats?.kpis?.first()?.value == "8" }
    assertNull(fresh.notice)
  }

  @Test
  fun whatIsMissingSaysItByItself() = test {
    activities = { _, _ -> offline() }
    val app = open()
    app.stats.opened()
    assertNull(app.stats.state.first { it.failed && it.recent != null }.notice)
  }

  @Test
  fun aLimitIsWaitedOut() = test {
    activities = { _, _ -> json(429, "{}").newBuilder().addHeader("Retry-After", "30").build() }
    val app = open()
    app.stats.opened()
    app.stats.state.first { it.failed }
    activities = ::logged
    // Nobody asks again but Stats itself.
    app.whole()
  }

  /** Settings shows it without opening the page. */
  @Test
  fun theStreakFollowsTheDay() = test {
    val app = open()
    app.stats.opened()
    app.whole()
    assertEquals("3 days", app.stats.label.first { it.isNotEmpty() })
    now += 3.days
    assertEquals("0 days", app.stats.label.first { it != "3 days" })
  }

  @Test
  fun aLibraryThatFailsSaysSo() = test {
    val lists = lists
    this@StatsTest.lists = { offline() }
    val app = open()
    app.stats.opened()
    assertNull(app.stats.state.first { it.listFailed }.recent)
    this@StatsTest.lists = lists
    app.stats.retry()
    assertEquals(3, app.stats.state.first { it.recent != null }.recent?.size)
  }

  /** Home is asking as Stats opens, and the session ends before its turn. */
  @Test
  fun signingOutWhileItWaitsIsHarmless() = test {
    val app = open()
    app.session.state.first { app.session.viewer != null }
    val asked = CompletableDeferred<Unit>()
    val answer = CompletableDeferred<HttpResponse>()
    activities = { _, _ ->
      asked.complete(Unit)
      answer.await()
    }
    val home = backgroundScope.launch { app.readings.refresh("abc", 7, DAYS) }
    asked.await()
    app.stats.opened()
    runCurrent()
    app.session.signOut()
    activities = ::logged
    home.cancel()
    app.readings.state.first { it != null }
  }

  @Test
  fun anotherAccountsAreNotShown() = test {
    saved.write("reading-genres", """{"user":8,"at":${now.epochSeconds},"total":5,"list":[{"name":"Drama","chapters":5}]}""")
    saved.write("reading-stats", """{"user":8,"from":0,"to":0,"reads":[]}""")
    activities = { _, _ -> offline() }
    val app = open()
    app.stats.opened()
    val state = app.stats.state.first { it.failed }
    assertNull(state.genres)
    assertNull(state.stats)
  }
}
