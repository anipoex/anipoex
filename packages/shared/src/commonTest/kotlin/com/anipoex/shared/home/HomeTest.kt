package com.anipoex.shared.home

import com.anipoex.shared.Memory
import com.anipoex.shared.Settings
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.Device
import com.anipoex.shared.anilist.FakeAniList
import com.anipoex.shared.anilist.json
import com.anipoex.shared.anilist.offline
import com.anipoex.shared.anilist.viewer
import com.anipoex.shared.detail.AniListDetails
import com.anipoex.shared.detail.Details
import com.anipoex.shared.detail.page
import com.anipoex.shared.home.SectionId.Following
import com.anipoex.shared.home.SectionId.Genres
import com.anipoex.shared.home.SectionId.Global
import com.anipoex.shared.home.SectionId.New
import com.anipoex.shared.home.SectionId.Planning
import com.anipoex.shared.home.SectionId.Releasing
import com.anipoex.shared.home.SectionId.Top
import com.anipoex.shared.home.SectionId.Trending
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.library.MemoryStore
import com.anipoex.shared.library.Publication
import com.anipoex.shared.library.entry
import com.anipoex.shared.library.group
import com.anipoex.shared.library.library
import com.anipoex.shared.library.plan
import com.anipoex.shared.library.work
import com.anipoex.shared.search.SearchFormat
import com.anipoex.shared.search.SearchParams
import com.anipoex.shared.search.SearchSort
import com.anipoex.shared.search.found
import com.anipoex.shared.search.media
import com.anipoex.shared.session.Session
import com.anipoex.shared.tracking.Notes
import com.anipoex.shared.tracking.today
import com.apollographql.apollo.api.http.HttpResponse
import kotlin.concurrent.Volatile
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlin.time.Instant
import kotlin.time.TimeSource
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.plus
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement

private fun limited() =
  json(429, """{"data":null}""").newBuilder().addHeader("Retry-After", "30").build()

private fun activity(id: Int, user: Int = 50, status: String = "read chapter", progress: String? = "12") =
  """{"__typename":"ListActivity","id":$id,"status":"$status","progress":${progress?.let { "\"$it\"" }},
  "createdAt":1799999400,"user":{"__typename":"User","id":$user,"name":"User $user",
  "avatar":{"__typename":"UserAvatar","medium":"u.png"}},"media":${work(id + 100)}}"""

private fun activities(vararg activities: String) =
  json(200, """{"data":{"Page":{"__typename":"Page","activities":[${activities.joinToString()}]}}}""")

private fun genres(vararg names: String) =
  json(200, """{"data":{"GenreCollection":[${names.joinToString { "\"$it\"" }}]}}""")

class HomeTest {
  @Volatile private var now = Instant.fromEpochSeconds(1_800_000_000)
  private val device = Device()
  private val saved = Memory()
  private val layouts = SavedHomeLayout(Settings(saved))

  /** The sections asked for, in the order they came. */
  private val asks = MutableStateFlow(emptyList<SectionId>())
  private val asked
    get() = asks.value

  private var lists: () -> HttpResponse = { library(group("Reading", false, entry(1))) }
  private var detail = page()
  private var who: () -> HttpResponse = { viewer() }
  private var answers: suspend (SectionId) -> HttpResponse = ::usual

  private val aniList =
    FakeAniList {
      when (it) {
        "Viewer" -> who()
        "Library" -> lists()
        "MangaDetail" -> detail
        "SaveTracking" -> offline()
        else -> error(it)
      }
    }

  init {
    aniList.instead = { operation, variables ->
      section(operation, variables)?.let {
        asks.update { asked -> asked + it }
        answers(it)
      }
    }
  }

  private fun usual(section: SectionId): HttpResponse =
    when (section) {
      Genres -> genres("Action", "Hentai", "Drama")
      Following,
      Global -> activities(activity(1), activity(2, user = 7), activity(3, status = "plans to read", progress = null))
      else -> found(section.ordinal * 100 + 1..section.ordinal * 100 + 30)
    }

  private fun top(variables: Map<String, JsonElement>) = if ("startDateLike" in variables) SectionId.Because else Top

  private fun section(operation: String, variables: Map<String, JsonElement>): SectionId? =
    when (operation) {
      "Genres" -> Genres
      "ReadingActivity" -> SectionId.Reading
      "HomeActivity" -> if ("following" in variables) Following else Global
      "MangaSearch" ->
        when {
          "status" in variables -> Releasing
          "SCORE_DESC" in variables["sort"].toString() -> top(variables)
          "startDateLike" in variables -> New
          "country" in variables -> SectionId.Manhwa
          else -> Trending
        }
      else -> null
    }

  private class App(
    val home: Home,
    val session: Session,
    val library: AniListLibrary,
    val details: Details,
    val readNext: ReadNext,
    val readings: Readings,
    private val running: Job,
  ) {
    suspend fun settled() = home.state.first { state ->
      state.sections.isNotEmpty() && state.sections.none { it is HomeSection.Waiting }
    }

    suspend fun close() = running.cancelAndJoin()
  }

  private var listed = emptyList<Int>()

  private var continues: Flow<List<ContinueCard>?> = flowOf(emptyList())

  private fun TestScope.open(token: String? = "abc"): App {
    val running = Job(backgroundScope.coroutineContext[Job])
    val inside = backgroundScope + running
    val client = AniList(device, aniList)
    val session = Session(MemoryStore(token), "5", client, inside)
    val library = AniListLibrary(client, session, Notes(), inside)
    val details = AniListDetails(client, session, library, { _, _ -> }, inside)
    val readNext = ReadNext(client, library, details.state, inside)
    val readings = Readings(client, session, saved) { now }
    val home =
      AniListHome(
        client, session, readings, library, layouts, continues, readNext,
        flowOf(emptyList()), saved, inside,
        { listed = listed + it },
      ) { now }
    return App(home, session, library, details, readNext, readings, running)
  }

  private fun test(body: suspend TestScope.() -> Unit) = runTest(timeout = 10.seconds, testBody = body)

  private suspend fun settle() = withContext(Dispatchers.Default) { delay(60) }

  /** So many were asked for, and no more follow. */
  private suspend fun settled(asked: Int) {
    asks.first { it.size >= asked }
    settle()
  }

  private fun only(vararg sections: SectionId) {
    layouts.state.value.order.forEach { if ((it in layouts.state.value.on) != (it in sections)) layouts.toggle(it) }
    sections.forEachIndexed { index, section -> layouts.move(section, index) }
  }

  private inline fun <reified T : HomeSection> HomeState.the(id: SectionId) = sections.first { it.id == id } as T

  @Test
  fun eachSectionShowsWhatItAsksFor() = test {
    only(Trending, Genres, Releasing, New, Top, SectionId.Manhwa)
    val app = open()
    app.home.opened()
    val state = app.settled()
    assertEquals(layouts.state.value.visible, state.sections.map { it.id })
    val trending = state.the<HomeSection.Mangas>(Trending)
    assertEquals((301..310).toList(), trending.items.map { it.id })
    assertEquals("301-xl.jpg", trending.items.first().art)
    assertEquals(SearchParams(sort = SearchSort.Trending), trending.more)
    assertEquals(listOf("Action", "Drama"), state.the<HomeSection.Genres>(Genres).names)
    assertEquals(
      SearchParams(status = Publication.Releasing, sort = SearchSort.Popularity),
      state.the<HomeSection.Mangas>(Releasing).more,
    )
    assertEquals(
      SearchParams(year = today().year, sort = SearchSort.Popularity),
      state.the<HomeSection.Mangas>(New).more,
    )
    assertEquals(SearchParams(sort = SearchSort.Score), state.the<HomeSection.Mangas>(Top).more)
    assertEquals(6, asked.size)
  }

  @Test
  fun activityLeavesTheViewersOwnOut() = test {
    only(Following, Global)
    val app = open()
    app.home.opened()
    val rows =
      app.home.state.map { (it.sections.firstOrNull() as? HomeSection.Activities)?.items.orEmpty() }
        .first { rows -> rows.map { it.id } == listOf(1, 3) }
    val (read, planned) = rows
    assertEquals("User 50" to "read chapter 12 of", read.user to read.action)
    assertEquals(101 to "Manga 101", read.manga to read.title)
    assertEquals("10m ago", read.ago.short)
    assertEquals("User 50 read chapter 12 of Manga 101, 10 minutes ago", read.spoken)
    assertEquals("plans to read", planned.action)
  }

  @Test
  fun planningComesFromTheLibrary() = test {
    val planned = (1..12).map { entry(it, "PLANNING", updated = it) }
    lists = { library(group("Planning", false, *planned.toTypedArray()), group("Reading", false, entry(20))) }
    only(Planning)
    val app = open()
    app.home.opened()
    assertEquals((12 downTo 3).toList(), app.settled().the<HomeSection.Mangas>(Planning).items.map { it.id })
    assertEquals(emptyList(), asked)
  }

  @Test
  fun planningAloneWaitsFailsAndComesBack() = test {
    lists = { offline() }
    only(Planning)
    val app = open()
    app.home.opened()
    app.home.state.first { it.sections == listOf(HomeSection.Waiting(Planning)) }
    app.home.state.first { it.failed && it.sections.isEmpty() }
    lists = { library(group("Planning", false, entry(3, "PLANNING"))) }
    app.home.retry()
    assertFalse(app.settled().failed)
  }

  @Test
  fun whatAniListHasInTheListsIsTold() = test {
    answers = { found(1..5, listed = setOf(2, 4)) }
    only(Trending)
    val app = open()
    app.home.opened()
    app.settled()
    assertEquals(listOf(2, 4), listed)
  }

  private fun recommended(vararg nodes: String) =
    page(
      1,
      more =
        ""","recommendations":{"__typename":"RecommendationConnection","nodes":[${nodes.joinToString()}]}""",
    )

  private fun node(id: Int, votes: Int, listed: Boolean = false, adult: Boolean = false, format: String = "MANGA") =
    """{"__typename":"Recommendation","rating":$votes,"mediaRecommendation":${
      media(id, listed = listed).dropLast(1)
    },"isAdult":$adult,"format":"$format"}}"""

  @Test
  fun aMangaOpenedOnceBringsReadNext() = test {
    detail =
      recommended(
        node(50, 5), node(51, 9), node(52, 7, listed = true), node(53, 7, adult = true),
        node(54, 7, format = "NOVEL"), node(55, -3), node(2, 8),
      )
    lists = { library(group("Reading", false, entry(1, score = 9.0), entry(2))) }
    only(SectionId.Because)
    val app = open()
    app.home.opened()
    val before = app.settled().the<HomeSection.ReadNext>(SectionId.Because)
    assertEquals("Top rated in ${today().year}", before.items.first().why)
    assertEquals("Open a manga you read to get picks for you", before.hint)
    val topRated = SearchParams(format = SearchFormat.Manga, year = today().year, sort = SearchSort.Score)
    assertEquals(topRated, before.more)
    app.details.open(1)
    val after =
      app.home.state.first { (it.sections.first() as? HomeSection.ReadNext)?.hint == null }
        .the<HomeSection.ReadNext>(SectionId.Because)
    assertEquals(listOf(51, 50), after.items.map { it.manga.id })
    assertEquals("You gave Manga 1 a 9 · 9 agree", after.items.first().why)
    assertEquals(SearchParams(recommended = true), after.more)
    assertTrue(after.items.first().spoken.endsWith("You gave Manga 1 a 9 · 9 agree"))
    // Added from its card, it leaves.
    app.library.plan(51)
    app.home.state.first { state ->
      state.the<HomeSection.ReadNext>(SectionId.Because).items.map { it.manga.id } == listOf(50)
    }
  }

  @Test
  fun theTopRatedLeaveOutWhatIsListed() = test {
    answers = { found(1..5, listed = setOf(2)) }
    lists = { library(group("Reading", false, entry(4))) }
    only(SectionId.Because)
    val app = open()
    app.library.state.first { it.lists.isNotEmpty() }
    app.home.opened()
    val ids = app.home.state.first { state -> state.sections.any { it is HomeSection.ReadNext } }
    assertEquals(listOf(1, 3, 5), ids.the<HomeSection.ReadNext>(SectionId.Because).items.map { it.manga.id })
  }

  @Test
  fun nothingIsReadForASectionThatIsOff() = test {
    var read = false
    continues = flow {
      read = true
      emit(emptyList())
    }
    only(Trending)
    val app = open()
    app.home.opened()
    app.settled()
    settle()
    assertFalse(read)
    layouts.toggle(SectionId.Continue)
    settle()
    assertTrue(read)
  }

  /** The next run has them without opening anything, and asks for no top rated. */
  @Test
  fun readNextComesFromWhatTheDeviceKeeps() = test {
    detail = recommended(node(50, 5))
    only(SectionId.Because)
    open().run {
      library.state.first { it.lists.isNotEmpty() }
      details.open(1)
      details.state.first { !it.loading }
      close()
    }
    val app = open()
    app.home.opened()
    assertEquals(listOf(50), app.settled().the<HomeSection.ReadNext>(SectionId.Because).items.map { it.manga.id })
    assertEquals(emptyList(), asked)
  }

  /** The search asks for them on its own when Home doesn't show them. */
  @Test
  fun suggestionsAskedForAgainAreNotTheLastOnes() = test {
    detail = recommended(node(50, 5), node(51, 9))
    val app = open()
    app.library.state.first { it.lists.isNotEmpty() }
    app.details.open(1)
    app.details.state.first { !it.loading }
    suspend fun found() = app.readNext.suggestions.filterNotNull().first().map { it.manga.work.id }
    assertEquals(listOf(51, 50), found())
    // Nobody listens: the last ones go.
    while (app.readNext.suggestions.value != null) settle()
    app.library.plan(51)
    app.library.state.first { app.library.tracking(51) != null }
    assertEquals(listOf(50), found())
  }

  private fun reads(vararg ago: Int) =
    json(
      200,
      """{"data":{"Page":{"__typename":"Page","pageInfo":{"__typename":"PageInfo","hasNextPage":false},"activities":[${
        ago.joinToString {
          """{"__typename":"ListActivity","id":${900 - it},"status":"read chapter","progress":"1 - 2",
          "createdAt":${now.epochSeconds - it * 86_400}}"""
        }
      }]}}}""",
    )

  @Test
  fun theReadingCardComesFromTheViewersOwnReads() = test {
    answers = { if (it == SectionId.Reading) reads(0, 1, 2) else usual(it) }
    only(SectionId.Reading)
    open().run {
      home.opened()
      assertEquals("3 days", settled().the<HomeSection.Reading>(SectionId.Reading).card.streak)
      close()
    }
    // Ten minutes on it is asked again, and until it answers the last one shows.
    now += 11.minutes
    answers = { offline() }
    val app = open()
    app.home.opened()
    assertEquals("3 days", app.settled().the<HomeSection.Reading>(SectionId.Reading).card.streak)
    asks.first { it.size == 2 }
  }

  @Test
  fun whatStatsAskedForReachesTheCard() = test {
    answers = { if (it == SectionId.Reading) reads(0) else usual(it) }
    only(SectionId.Reading)
    val app = open()
    app.home.opened()
    assertEquals("1 day", app.settled().the<HomeSection.Reading>(SectionId.Reading).card.streak)
    now += 11.minutes
    answers = { if (it == SectionId.Reading) reads(0, 1, 2) else usual(it) }
    app.readings.refresh("abc", STATS_DAYS)
    app.home.state.first { state -> state.sections.any { it is HomeSection.Reading && it.card.streak == "3 days" } }
  }

  @Test
  fun anotherAccountsReadsAreNotShown() = test {
    saved.write("reading-stats", """{"user":8,"from":0,"to":0,"reads":[]}""")
    answers = { offline() }
    only(SectionId.Reading)
    val app = open()
    app.home.opened()
    assertEquals(emptyList(), app.home.state.first { it.failed }.sections)
  }

  @Test
  fun anEmptySectionIsNotThere() = test {
    answers = { if (it == Following) activities(activity(2, user = 7)) else usual(it) }
    only(Following, Planning, Genres)
    val app = open()
    app.home.opened()
    app.session.state.first { app.session.viewer != null }
    app.home.state.first { state -> state.sections.map { it.id } == listOf(Genres) }
  }

  @Test
  fun nothingIsAskedBeforeHomeOpensNorSignedOut() = test {
    open()
    settle()
    assertEquals(emptyList(), asked)
    val out = open(token = null)
    out.home.opened()
    settle()
    assertEquals(emptyList(), asked)
    assertEquals(emptyList(), out.home.state.value.sections)
  }

  @Test
  fun onlyWhatIsStaleIsAskedAgain() = test {
    only(Trending, Following)
    val app = open()
    app.home.opened()
    app.settled()
    app.home.opened()
    settle()
    assertEquals(2, asked.size)
    now += 11.minutes
    app.home.opened()
    settled(3)
    assertEquals(listOf(Following), asked.drop(2))
    now += 13.hours
    app.home.opened()
    settled(5)
    assertEquals(setOf(Trending, Following), asked.drop(3).toSet())
    // A clock set back would keep them fresh for days.
    now -= 48.hours
    app.home.opened()
    settled(7)
    assertEquals(7, asked.size)
  }

  @Test
  fun theNextRunStartsWithWhatTheLastOneHad() = test {
    only(Trending, Genres)
    open().run {
      home.opened()
      settled()
      close()
    }
    answers = { offline() }
    now += 1.hours
    val app = open()
    app.home.opened()
    assertEquals(10, app.settled().the<HomeSection.Mangas>(Trending).items.size)
    assertEquals(2, asked.size)
    now += 12.hours
    app.home.opened()
    settle()
    assertEquals(4, asked.size)
    val state = app.home.state.value
    assertEquals(listOf(Trending, Genres), state.sections.map { it.id })
    assertFalse(state.failed)
  }

  @Test
  fun aSectionTurnedOnIsAskedAlone() = test {
    only(Trending)
    val app = open()
    layouts.toggle(Top)
    settle()
    assertEquals(emptyList(), asked)
    app.home.opened()
    app.settled()
    layouts.toggle(Genres)
    app.home.state.first { state -> state.sections.any { it is HomeSection.Genres } }
    assertEquals(listOf(Genres), asked.drop(2))
  }

  @Test
  fun threeAtATimeInTheOrderShown() = test {
    val gate = CompletableDeferred<Unit>()
    answers = {
      gate.await()
      usual(it)
    }
    only(Trending, Genres, Following, Releasing, New)
    val app = open()
    app.home.opened()
    settled(3)
    assertEquals(setOf(Trending, Genres, Following), asked.toSet())
    assertEquals(3, asked.size)
    assertTrue(app.home.state.value.sections.all { it is HomeSection.Waiting })
    gate.complete(Unit)
    app.settled()
    assertEquals(setOf(Releasing, New), asked.drop(3).toSet())
  }

  @Test
  fun aRateLimitStopsTheRestUntilItsWaitEnds() = test {
    val times = mutableMapOf<SectionId, Long>()
    var first = true
    answers = {
      if (first) {
        first = false
        limited()
      } else {
        times[it] = testScheduler.currentTime
        usual(it)
      }
    }
    only(Trending)
    val app = open()
    app.home.opened()
    app.home.state.first { state -> state.sections.any { it is HomeSection.Mangas } }
    assertEquals(listOf(Trending, Trending), asked)
    assertTrue(times.getValue(Trending) >= 30_000, "$times")
    assertFalse(app.home.state.value.failed)
  }

  @Test
  fun whatWaitsBehindARateLimitDoesNotGoOut() = test {
    val gates = SectionId.entries.associateWith { CompletableDeferred<HttpResponse>() }
    answers = { gates.getValue(it).await() }
    only(Trending, Genres, Following, Releasing, New)
    val app = open()
    app.home.opened()
    settled(3)
    val late = MutableStateFlow(emptyList<Long>())
    gates.getValue(Trending).complete(limited())
    answers = {
      late.update { it + testScheduler.currentTime }
      usual(it)
    }
    // The refusal comes first. Holding the thread keeps the test's clock from going on.
    val since = TimeSource.Monotonic.markNow()
    while (since.elapsedNow() < 60.milliseconds) {}
    gates.getValue(Genres).complete(usual(Genres))
    gates.getValue(Following).complete(usual(Following))
    app.settled()
    assertEquals(setOf(Trending, Releasing, New), asked.drop(3).toSet())
    assertTrue(late.value.all { it >= 30_000 }, "${late.value}")
  }

  @Test
  fun offlineWithNothingToShowSaysSo() = test {
    answers = { offline() }
    only(Trending, Genres)
    val app = open()
    app.home.opened()
    app.home.state.first { it.failed }
    assertEquals(emptyList(), app.home.state.value.sections)
    // Coming back at once doesn't insist; a minute later it does.
    app.home.opened()
    settled(2)
    assertEquals(2, asked.size)
    now += 61.seconds
    app.home.opened()
    settled(4)
    assertEquals(4, asked.size)
  }

  /** Its reads are asked for by the viewer, who isn't known yet. */
  @Test
  fun theReadingCardDoesNotWaitForAViewerWhoNeverCame() = test {
    who = { offline() }
    answers = { offline() }
    only(SectionId.Reading, Trending)
    val app = open()
    app.home.opened()
    app.home.state.first { it.failed && it.sections.isEmpty() }
  }

  @Test
  fun tryAgainDoesNotWait() = test {
    answers = { offline() }
    only(Trending, Genres)
    val app = open()
    app.home.opened()
    app.home.state.first { it.failed }
    val gate = CompletableDeferred<Unit>()
    answers = {
      gate.await()
      usual(it)
    }
    app.home.retry()
    // What failed stays said while it is asked again.
    assertTrue(app.home.state.first { it.retrying }.failed)
    gate.complete(Unit)
    val state = app.home.state.first { !it.retrying }
    assertFalse(state.failed)
    assertEquals(2, state.sections.size)
  }

  @Test
  fun tryAgainWaitsForWhatWasAlreadyAsked() = test {
    answers = { offline() }
    only(Trending, Genres)
    val app = open()
    app.home.opened()
    app.home.state.first { it.failed }
    val gate = CompletableDeferred<Unit>()
    answers = {
      gate.await()
      usual(it)
    }
    now += 61.seconds
    app.home.opened()
    settled(4)
    app.home.retry()
    settle()
    assertTrue(app.home.state.value.retrying)
    gate.complete(Unit)
    assertEquals(2, app.home.state.first { !it.retrying }.sections.size)
    assertEquals(4, asked.size)
  }

  /** Not worth a word while something else shows. */
  @Test
  fun aSectionThatFailedAloneIsNotThere() = test {
    answers = { if (it == Genres) offline() else usual(it) }
    only(Trending, Genres)
    val app = open()
    app.home.opened()
    app.home.state.first { state -> state.sections.map { it.id } == listOf(Trending) }
    assertFalse(app.home.state.value.failed)
  }

  @Test
  fun anotherAccountStartsEmpty() = test {
    only(Trending, Genres)
    val app = open()
    app.home.opened()
    app.settled()
    val late = CompletableDeferred<Unit>()
    answers = {
      late.await()
      found(901..905)
    }
    now += 13.hours
    app.home.opened()
    settle()
    app.session.signOut()
    app.home.state.first { it.sections.isEmpty() }
    val gate = CompletableDeferred<Unit>()
    answers = {
      gate.await()
      usual(it)
    }
    app.session.settle("com.anipoex.next://auth#access_token=other&token_type=Bearer&expires_in=1")
    app.home.state.first { state -> state.sections.size == 2 && state.sections.all { it is HomeSection.Waiting } }
    late.complete(Unit)
    settle()
    assertTrue(app.home.state.value.sections.all { it is HomeSection.Waiting })
    gate.complete(Unit)
    app.settled()
    assertEquals(6, asked.size)
  }
}
