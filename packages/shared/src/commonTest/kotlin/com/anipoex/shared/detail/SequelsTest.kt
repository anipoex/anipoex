package com.anipoex.shared.detail

import com.anipoex.shared.Memory
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.Device
import com.anipoex.shared.anilist.FakeAniList
import com.anipoex.shared.anilist.offline
import com.anipoex.shared.anilist.viewer
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.library.MemoryStore
import com.anipoex.shared.library.Publication
import com.anipoex.shared.library.Work
import com.anipoex.shared.library.entry
import com.anipoex.shared.library.group
import com.anipoex.shared.library.library
import com.anipoex.shared.session.Session
import com.anipoex.shared.sources.Exclusion
import com.anipoex.shared.sources.Probe
import com.anipoex.shared.sources.Reason
import com.anipoex.shared.sources.Season
import com.anipoex.shared.sources.SourceStore
import com.anipoex.shared.sources.SourcesSetup
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.TrackingForm
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.mapNotNull
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive

class SequelsTest : SourcesSetup() {
  private fun work(id: Int, chapters: Int?, status: Publication = Publication.Finished) =
    Work(id, "Season $id", "$id.jpg", null, status, chapters, null, null, null, emptyList(), emptyList())

  private fun season(id: Int, from: Int, to: Int, count: Int, status: Publication = Publication.Releasing) =
    NextSeason(work(id, null, status), from, to, count)

  private val reading = TrackingForm(status = ListStatus.Reading, progress = 5)

  @Test
  fun aRunningSequelHasTheRest() = runTest {
    val all = nextSeasons(Sequel(work(2, 10, Publication.Releasing), null), end = 81, last = 102) { error("asked") }
    assertEquals(listOf(listOf(82, 102, 21)), all.map { listOf(it.from, it.to, it.count) })
    val none = nextSeasons(Sequel(work(2, null, Publication.Releasing), null), end = 81, last = 81) { error("asked") }
    assertEquals(listOf(listOf(82, 81, 0)), none.map { listOf(it.from, it.to, it.count) })
    val behind = nextSeasons(Sequel(work(2, null, Publication.Releasing), null), end = 81, last = 60) { error("asked") }
    assertEquals(listOf(listOf(82, 81, 0)), behind.map { listOf(it.from, it.to, it.count) })
  }

  @Test
  fun aFinishedSequelGoesOnToTheNextThreeAtMost() = runTest {
    val all = nextSeasons(Sequel(work(2, 10), null), end = 80, last = 500) { Sequel(work(it.work.id + 1, 10), null) }
    assertEquals(listOf(2, 3, 4), all.map { it.work.id })
    assertEquals(listOf(81 to 90, 91 to 100, 101 to 110), all.map { it.from to it.to })
    val short = nextSeasons(Sequel(work(2, 10), null), end = 80, last = 90) { error("asked") }
    assertEquals(10, short.single().count)
    val unknown = nextSeasons(Sequel(work(2, 10), null), end = 80, last = 95) { null }
    assertEquals(2, unknown.single().work.id)
  }

  @Test
  fun theCardOffersASequelTheSourcesHave() {
    val card = sequelCard(listOf(season(2, 82, 102, 21)), { null }, { false })!!
    assertEquals("Next season", card.heading)
    assertEquals("21 chapters past ch. 81", card.rows.single().line)
    assertEquals("Season 2, not on your list, Releasing, 21 chapters after chapter 81", card.rows.single().spoken)
    assertEquals(2, card.target?.id)
  }

  @Test
  fun aListedSequelHasNothingToAdd() {
    val card = sequelCard(listOf(season(2, 82, 102, 21)), { reading }, { true })!!
    assertEquals("Reading · c.5" to "Season 2, Reading, chapter 5", card.rows.single().run { line to spoken })
    assertNull(card.target)
    val planning = TrackingForm(status = ListStatus.Planning)
    val planned = sequelCard(listOf(season(2, 82, 102, 21)), { planning }, { false })!!
    assertEquals("Planning" to "Season 2, Planning", planned.rows.single().run { line to spoken })
  }

  @Test
  fun oneNoSourceReachesIsOnlyALink() {
    val card = sequelCard(listOf(season(2, 82, 81, 0)), { null }, { false })!!
    assertEquals("Sequel on AniList" to "Not on your sources yet", card.heading to card.rows.single().line)
    assertNull(card.target)
  }

  @Test
  fun eachSeasonHasARowAndOnlyTheMissingOneIsAdded() {
    val all = listOf(season(2, 82, 121, 40, Publication.Finished), season(3, 122, 140, 19))
    val card = sequelCard(all, { if (it == 2) reading.copy(status = ListStatus.Completed) else null }, { false })!!
    assertEquals("Continues in 2 entries", card.heading)
    assertEquals(listOf("Completed · ch. 82–121", "19 chapters past ch. 121"), card.rows.map { it.line })
    assertEquals("Season 2, Completed, chapters 82 to 121", card.rows.first().spoken)
    assertEquals(3, card.target?.id)
  }

  @Test
  fun theHiddenOnesAreNamed() {
    assertNull(sequelCard(listOf(season(2, 82, 102, 21)), { null }, { true }))
    val one = HiddenSequels(listOf(2), listOf("Two"))
    assertEquals(listOf("Two", null, "Hidden: Two", "Show Two"), listOf(one.text, one.titles, one.spoken, one.show))
    val three = HiddenSequels(listOf(2, 3, 4), listOf("Two", "Three", "Four"))
    assertEquals(
      listOf("3 sequels", "Two · Three · Four", "Hidden: 3 sequels: Two, Three and Four", "Show Two, Three and Four"),
      listOf(three.text, three.titles, three.spoken, three.show),
    )
  }

  /** By manga, what AniList says it is related to. */
  private val related = mutableMapOf<Int, String>()
  private val questions = MutableStateFlow(emptyList<Pair<String, Int>>())
  private var lists = { library(group("Completed", false, finished(1))) }
  private val aniList: FakeAniList = FakeAniList { operation ->
    when (operation) {
      "Viewer" -> viewer()
      "Library" -> lists()
      "SaveTracking" -> offline()
      "MangaDetail",
      "Prequels" -> {
        val id = aniList.variables.getValue(operation).getValue("id").jsonPrimitive.int
        questions.update { it + (operation to id) }
        related[id]?.let { page(id, more = it) } ?: offline()
      }
      else -> error(operation)
    }
  }
  private val memory = Memory()

  private fun finished(id: Int) = entry(id, "COMPLETED", chapters = 40).replace("RELEASING", "FINISHED")

  private class App(
    val library: AniListLibrary,
    val details: Details,
    val store: SourceStore,
    val sequels: SourceSequels,
    val marks: SequelMarks,
  ) {
    suspend fun suggested(what: (List<SeasonCard>) -> Boolean) = sequels.suggested.mapNotNull { it }.first(what)
  }

  private suspend fun TestScope.app(marks: SequelMarks = SequelMarks(memory)): App {
    val client = AniList(Device(), aniList)
    val session = Session(MemoryStore("abc"), "5", client, backgroundScope)
    val library = AniListLibrary(client, session, notes, backgroundScope)
    library.state.first { it.lists.isNotEmpty() && !it.refreshing }
    val store = SourceStore(notes, files, backgroundScope)
    val details = AniListDetails(client, session, library, store::keepSeason, backgroundScope)
    val sequels = SourceSequels(client, session, library, store, marks, details.state, backgroundScope)
    return App(library, details, store, sequels, marks)
  }

  private suspend fun App.reaches(manga: Int, latest: Int, beyond: Int? = null, matched: Boolean = true) =
    store.record(manga, "a", Probe("", "", latest.toDouble(), latest, matched, false, updatedAt = 1, beyond = beyond))

  private fun test(body: suspend TestScope.() -> Unit) = runTest(timeout = 10.seconds, testBody = body)

  private fun sequel(id: Int, chapters: Int? = null, status: String = "RELEASING", start: String = date(2021)) =
    relations(related("SEQUEL", id, chapters, start, status = status))

  @Test
  fun homeSuggestsTheSequelTheSourcesHave() = test {
    related[1] = sequel(2)
    val app = app()
    app.reaches(1, 52)
    val card = app.suggested { it.isNotEmpty() }.single()
    assertEquals(listOf(2, 1), listOf(card.manga.id, card.after))
    assertEquals(12, card.manga.unread)
    assertEquals("after Manga 1", card.caption)
    assertEquals("Romaji 2, new season after Manga 1, 12 chapters", card.manga.spoken)
    assertEquals(listOf("Prequels" to 1), questions.value)
    // Hidden, it goes; shown again, it comes back.
    app.sequels.hide(2)
    app.suggested { it.isEmpty() }
    app.sequels.show(listOf(2))
    app.suggested { it.isNotEmpty() }
    app.library.save(2, TrackingForm(), TrackingForm(status = ListStatus.Planning))
    app.suggested { it.isEmpty() }
  }

  @Test
  fun withNothingPastTheEndItAsksNothing() = test {
    val app = app()
    app.reaches(1, 40)
    assertEquals(emptyList(), app.suggested { true })
    app.reaches(1, 52)
    app.store.judge(1) { it.copy(excluded = mapOf("a" to Exclusion(Reason.entries.first().key, 1))) }
    assertEquals(emptyList(), app.suggested { true })
    assertEquals(emptyList(), questions.value)
  }

  @Test
  fun aSourceCountsPastTheEndOnlyWithTheRightManga() = test {
    related[1] = sequel(2)
    val app = app()
    // It was scanned with the end known, so its latest stops there.
    app.reaches(1, 40, beyond = 52)
    assertEquals(12, app.suggested { it.isNotEmpty() }.single().manga.unread)
    app.reaches(1, 52, matched = false)
    app.suggested { it.isEmpty() }
  }

  @Test
  fun aSequelOfTwoIsSuggestedOnce() = test {
    lists = { library(group("Completed", false, finished(1), finished(3))) }
    related[1] = sequel(2)
    related[3] = sequel(2)
    val app = app()
    app.reaches(1, 52)
    app.reaches(3, 52)
    app.suggested { it.isNotEmpty() }
    questions.first { it.size == 2 }
    assertEquals(listOf(2), app.suggested { it.isNotEmpty() }.map { it.manga.id })
  }

  @Test
  fun oneAniListRefusesIsNotAskedAgain() = test {
    val app = app()
    app.reaches(1, 52)
    val cards = app.sequels.suggested.filterNotNull().stateIn(backgroundScope)
    questions.first { it.isNotEmpty() }
    app.reaches(1, 53)
    app.sequels.hide(9)
    withContext(Dispatchers.Default) { delay(60) }
    assertEquals(emptyList(), cards.value)
    assertEquals(1, questions.value.size)
  }

  @Test
  fun aScanBringsItWhileHomeIsOpen() = test {
    related[1] = sequel(2)
    val app = app()
    app.reaches(1, 40)
    val cards = app.sequels.suggested.filterNotNull().stateIn(backgroundScope)
    assertEquals(emptyList(), cards.value)
    app.reaches(1, 52)
    cards.first { it.isNotEmpty() }
  }

  @Test
  fun homeAsksForThreeOfThoseNeverOpened() = test {
    lists = { library(group("Completed", false, *(1..6).map { finished(it) }.toTypedArray())) }
    (1..6).forEach { related[it] = sequel(it + 100) }
    val app = app()
    (1..6).forEach { app.reaches(it, 52) }
    assertEquals(listOf(101, 102, 103), app.suggested { it.isNotEmpty() }.map { it.manga.id })
    app.suggested { it.size == 3 }
    assertEquals(3, questions.value.size)
  }

  @Test
  fun theOpenMangasCardFollowsTheChain() = test {
    related[1] = sequel(2, 10, "FINISHED")
    related[2] = sequel(3, start = date(2022))
    val app = app()
    app.reaches(1, 55)
    app.details.open(1)
    val state = app.sequels.state.first { it.card?.rows?.size == 2 }
    assertEquals(1, state.manga)
    assertEquals(listOf("10 chapters past ch. 40", "5 chapters past ch. 50"), state.card?.rows?.map { it.line })
    app.sequels.hide(2)
    val hidden = app.sequels.state.first { it.hidden != null }
    assertEquals(listOf(2) to listOf(3), hidden.hidden?.ids to hidden.card?.rows?.map { it.id })
    // Listed, there is nothing left to hide.
    app.library.save(2, TrackingForm(), TrackingForm(status = ListStatus.Planning))
    assertEquals(listOf(2, 3), app.sequels.state.first { it.hidden == null }.card?.rows?.map { it.id })
  }

  @Test
  fun theOpenPageAsksForItsSequelOnce() = test {
    related[1] = sequel(2)
    val app = app()
    app.reaches(1, 52)
    app.store.keepSeason(1, Chain(Season(chapters = 40, sequel = true)))
    val states = app.sequels.state.stateIn(backgroundScope)
    app.details.open(1)
    states.first { it.card != null }
    assertEquals(listOf("MangaDetail" to 1), questions.value)
  }

  @Test
  fun aSpinOffThatBeganBeforeIsNoSequel() = test {
    related[1] =
      relations(
        related("SEQUEL", 2, start = date(2010), status = "RELEASING"),
        related("SEQUEL", 6, status = "RELEASING"),
        related("SEQUEL", 3, format = "NOVEL", start = date(2021), status = "RELEASING"),
        related("SEQUEL", 4, start = date(2024), status = "RELEASING"),
        related("SEQUEL", 5, start = date(2021), status = "RELEASING"),
      )
    val app = app()
    app.reaches(1, 52)
    app.details.open(1)
    assertEquals(listOf(5), app.sequels.state.first { it.card != null }.card?.rows?.map { it.id })
  }

  @Test
  fun marksStayAndSyncByField() = test {
    val marks = SequelMarks(memory)
    marks.hide(2)
    assertTrue(SequelMarks(memory).isHidden(2))
    val seen = marks.read()
    assertEquals(setOf("2/hiddenAt"), seen.keys)
    // What the Expo app keeps there too stays.
    assertEquals(setOf("2/hiddenAt", "3/noticedAt"), marks.write(seen, mapOf("2/hiddenAt" to null, "3/noticedAt" to 5)))
    assertEquals(mapOf("3/noticedAt" to 5L), marks.read())
    marks.hide(3)
    assertEquals(emptySet(), marks.write(emptyMap(), mapOf("3/hiddenAt" to null)))
    assertEquals(9L, marks.decode(marks.encode(9)))
  }

  @Test
  fun aSequelIsToldOnceAndItsChaptersAreNotTheMangas() = test {
    related[1] = sequel(2)
    val app = app()
    app.reaches(1, 40, beyond = 43)
    val news = app.sequels.news(listOf(1), ask = true)
    val notice = news.notices.single()
    assertEquals(
      listOf<Any?>(2, "Romaji 2", "2.jpg", "New season of Manga 1 · 3 chapters"),
      listOf(notice.sequel, notice.title, notice.cover, notice.body),
    )
    assertEquals(mapOf(1 to 40), news.ends)
    app.marks.told(2)
    val again = app.sequels.news(listOf(1), ask = true)
    assertEquals(emptyList(), again.notices)
    assertEquals(mapOf(1 to 40), again.ends)
    assertTrue("2/noticedAt" in app.marks.read())
    assertEquals(emptyMap(), app.sequels.news(listOf(5), ask = true).ends)
  }

  @Test
  fun offScreenNothingIsAskedForASequel() = test {
    related[1] = sequel(2)
    val app = app()
    app.reaches(1, 40, beyond = 43)
    assertEquals(emptyMap(), app.sequels.news(listOf(1), ask = false).ends)
    assertEquals(emptyList(), questions.value)
    assertEquals(mapOf(1 to 40), app.sequels.news(listOf(1), ask = true).ends)
  }

  @Test
  fun aScanAsksForThreeAtMost() = test {
    lists = { library(group("Completed", false, *Array(5) { finished(it + 1) })) }
    for (id in 1..5) related[id] = sequel(id + 10)
    val app = app()
    for (id in 1..5) app.reaches(id, 40, beyond = 43)
    assertEquals(setOf(1, 2, 3), app.sequels.news((1..5).toList(), ask = true).ends.keys)
    assertEquals((1..5).toSet(), app.sequels.news((1..5).toList(), ask = true).ends.keys)
  }
}
