package com.anipoex.shared.sources

import com.anipoex.shared.detail.Chain
import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.extensions.SourceManga
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest

private val FIRST = Prequel(9, listOf("Zero"), 10)

class SeasonOffsetTest : SourcesSetup() {
  /** One, a finished season of five after one of ten. */
  private suspend fun TestScope.opened(chapters: Int? = 5, sequel: Boolean? = null): EngineSources {
    val sources = open()
    kept.keepSeason(1, Chain(Season(chapters = chapters, sequel = sequel, prequels = listOf(FIRST))))
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    return sources
  }

  private fun page(range: IntRange) = chapters(*range.reversed().toList().toIntArray())

  private fun probe(source: String) = kept.state.value.probes(1)[source]

  private fun SourcesState.label(source: String) = sources.first { it.source.id == source }.status.label

  @Test
  fun aPageThatNumbersOnShowsThisSeasonsChapters() = runTest {
    answers["chapters a"] = { page(1..15) }
    val sources = opened()
    sources.choose("a")
    val now = sources.shows(5, 4, 3, 2, 1)
    assertEquals((10 downTo 1).map { "Chapter $it" }, now.earlier.map { it.title })
    assertEquals(emptyList(), now.next)
    assertEquals("This season starts at chapter 11", now.seasonStart?.line)
    assertEquals("+5", now.label("a"))
    assertEquals(10 to 5.0, probe("a")?.run { offset to latest })
  }

  @Test
  fun theSequelsChaptersAreApart() = runTest {
    answers["chapters a"] = { page(1..18) }
    val sources = opened(sequel = true)
    sources.choose("a")
    val now = sources.shows(5, 4, 3, 2, 1)
    assertEquals(listOf(8.0, 7.0, 6.0), now.next.map { it.beyond })
    assertEquals("+5", now.label("a"))
  }

  @Test
  fun newChaptersAreCountedInAniListsNumbers() = runTest {
    answers["chapters a"] = { page(1..15) }
    answers["chapters b"] = { page(1..4) }
    val sources = opened()
    sources.scan().join()
    val now = sources.wait { it.chosen != null && it.chapters.isNotEmpty() }
    assertEquals("a", now.chosen?.id)
    assertEquals(listOf("+5", "+4"), now.sources.map { it.status.label })
    progress.value = 5
    assertFalse(sources.hasNew(1))
  }

  @Test
  fun changingTheOffsetRecountsWithoutReading() = runTest {
    answers["chapters a"] = { page(1..15) }
    val sources = opened()
    sources.choose("a")
    sources.shows(5, 4, 3, 2, 1)
    pages.clear()
    val read = probe("a")?.updatedAt
    now = 9
    sources.keepOffset("a", 12).join()
    sources.shows(3, 2, 1)
    sources.wait { it.label("a") == "+3" }
    assertEquals(read, probe("a")?.updatedAt)
    sources.keepOffset("a", 0).join()
    assertNull(sources.wait { it.chapters.size == 15 }.seasonStart)
    sources.keepOffset("a", null).join()
    sources.shows(5, 4, 3, 2, 1)
    assertEquals(emptyList(), pages.toList())
  }

  @Test
  fun aSeasonThatArrivesLaterRecountsWhatWasRead() = runTest {
    answers["chapters a"] = { page(1..15) }
    val sources = open()
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    sources.wait { it.chapters.size == 15 }
    kept.keepSeason(1, Chain(Season(chapters = 5, prequels = listOf(FIRST))))
    sources.shows(5, 4, 3, 2, 1)
    sources.wait { it.label("a") == "+5" }
  }

  @Test
  fun aProbeCountedWithAnotherOffsetWaitsForARead() = runTest {
    val sources = opened()
    // Another device's: its list isn't here.
    kept.record(1, "a", Probe("a", "Source a", 15.0, 15, matched = true, errored = false, updatedAt = 1))
    kept.record(1, "b", Probe("b", "Source b", 0.0, 0, matched = false, errored = false, updatedAt = 1))
    assertEquals("not scanned", sources.wait { it.label("b") == "no match" }.label("a"))
    assertFalse(sources.hasNew(1))
    answers["chapters a"] = { page(1..15) }
    sources.rescan("a").join()
    assertEquals("+5", sources.wait { it.label("a") == "+5" }.label("a"))
  }

  @Test
  fun aProbeOlderThanTheSeasonIsCountedOnOpening() = runTest {
    val sources = open()
    kept.keepSeason(1, Chain(Season(chapters = 5, prequels = listOf(FIRST))))
    val list = (15 downTo 1).map { Chapter("/c/$it", "Chapter $it", it.toDouble()) }
    files.keep(1, "a", StoredChapters(SourceManga("/m/One", "One"), list))
    kept.record(1, "a", Probe("a", "Source a", 15.0, 15, matched = true, errored = false, updatedAt = 1))
    opened.value = detail(1, "One")
    sources.wait { now -> now.sources.any { it.status.label == "+5" } }
    assertEquals(emptyList(), pages.toList())
  }

  @Test
  fun aPageInDoubtNeverBeatsOneAniListPlaced() = runTest {
    // Nothing says how many a running season has.
    answers["chapters a"] = { page(1..14) }
    answers["chapters b"] = { page(11..13) }
    val sources = opened(chapters = null)
    sources.scan().join()
    val now = sources.wait { it.chosen != null && !it.busy }
    assertEquals(true, probe("a")?.unsure)
    assertEquals("b", now.chosen?.id)
    assertEquals(listOf("b", "a"), now.sources.map { it.source.id })
    assertEquals(emptyList(), now.switches)
  }

  @Test
  fun thePrequelsPageIsNoMatch() = runTest {
    answers["search a"] = { found("Zero") }
    answers["chapters a"] = { page(1..10) }
    val sources = opened()
    sources.rescan("a").join()
    assertEquals(false, probe("a")?.matched)
    assertNull(files.chapters(1, "a"))
    assertEquals(listOf("a"), sources.wait { it.excluded.isNotEmpty() }.excluded.map { it.source.id })
    // Chosen by hand it is let go as it opens.
    sources.choose("a")
    until { pages.size == 2 }
    sources.wait { it.chosen == null }
    assertNull(files.chapters(1, "a"))
  }

  @Test
  fun aPageChosenByHandStaysWhateverItHolds() = runTest {
    answers["search a"] = { found("Zero") }
    answers["chapters a"] = { page(1..10) }
    val sources = opened()
    sources.searchTitles(listOf("a"))
    sources.wait { it.rail("a")?.loading == false }
    sources.match("a", "/m/Zero").join()
    assertEquals(true, probe("a")?.matched)
    val now = sources.wait { it.sources.any { row -> row.source.id == "a" && row.onlyEarlier } }
    assertTrue(now.sources.first { it.source.id == "a" }.offsetEditable)
    sources.choose("a")
    assertEquals(10, sources.wait { it.earlier.isNotEmpty() }.earlier.size)
  }

  @Test
  fun aPageTakenByItsTitleIsLetGo() = runTest {
    answers["chapters a"] = { page(1..10) }
    val sources = opened()
    sources.searchTitles(listOf("a"))
    until { probe("a") != null }
    assertEquals(false, probe("a")?.matched)
    assertEquals(emptyMap(), kept.state.value.manual(1))
  }

  @Test
  fun anOffsetTooHighKeepsThePageAndItsMenu() = runTest {
    answers["chapters a"] = { page(1..15) }
    val sources = opened()
    sources.rescan("a").join()
    sources.keepOffset("a", 20).join()
    sources.rescan("a").join()
    val row = sources.wait { now -> now.sources.any { it.onlyEarlier } }.sources.first { it.onlyEarlier }
    assertTrue(row.offsetEditable)
    assertTrue(row.spoken.endsWith("only earlier seasons"))
    assertNull(row.status.chapter, "it would say 0")
  }

  @Test
  fun anOffsetByHandBringsThePageBack() = runTest {
    answers["search a"] = { found("Zero") }
    answers["chapters a"] = { page(1..10) }
    val sources = opened()
    sources.rescan("a").join()
    assertEquals(false, probe("a")?.matched)
    sources.keepOffset("a", 6).join()
    sources.rescan("a").join()
    assertEquals("+4", sources.wait { now -> now.sources.any { it.source.id == "a" } }.label("a"))
  }

  @Test
  fun thePrequelsTitlesAreSearchedLast() = runTest {
    answers["search a"] = { if (queries.last() == "a Zero") found("Zero") else found("Other") }
    answers["chapters a"] = { page(1..15) }
    val sources = opened()
    sources.rescan("a").join()
    assertEquals(listOf("a One", "a Zero"), queries.toList())
    assertEquals("+5", sources.wait { it.label("a") == "+5" }.label("a"))
    // Its own page wins over the prequel's beside it.
    queries.clear()
    answers["search b"] = { found("Zero", "One") }
    answers["chapters b"] = { page(1..5) }
    sources.rescan("b").join()
    assertEquals("/m/One", files.chapters(1, "b")?.manga?.url)
  }

  @Test
  fun aChangeOfOffsetDuringAScanStands() = runTest {
    val go = CompletableDeferred<Unit>()
    answers["chapters a"] = { go.await(); page(1..15) }
    val sources = opened()
    val scan = sources.rescan("a")
    until { pages.isNotEmpty() }
    sources.keepOffset("a", 12).join()
    go.complete(Unit)
    scan.join()
    assertEquals(12 to 3.0, probe("a")?.run { offset to latest })
  }

  /** By then nothing is left to count it again. */
  @Test
  fun aChangeOfOffsetWhileAReadIsKeptStands() = runTest {
    answers["chapters a"] = { page(1..15) }
    answers["chapters b"] = { page(1..15) }
    val sources = opened()
    fun change(source: String) {
      onWrite["1-$source.json"] = {
        backgroundScope.launch(Dispatchers.Unconfined) { kept.keepOffset(1, source, 12) }
      }
    }
    change("a")
    sources.rescan("a").join()
    assertEquals(12 to 3.0, probe("a")?.run { offset to latest })
    change("b")
    sources.choose("b")
    sources.shows(3, 2, 1)
    assertEquals(12 to 3.0, probe("b")?.run { offset to latest })
  }

  @Test
  fun anOwnOffsetCanBeChangedAfterAFailedRead() = runTest {
    answers["chapters a"] = { page(1..15) }
    val sources = opened()
    sources.rescan("a").join()
    sources.keepOffset("a", 12).join()
    sources.choose("b")
    answers["chapters a"] = { error("Down") }
    answers["search a"] = { error("Down") }
    sources.rescan("a").join()
    val row = sources.wait { it.label("a") == "error" }.sources.first { it.source.id == "a" }
    assertFalse(row.chosen)
    assertTrue(row.offsetEditable)
  }

  @Test
  fun withoutPrequelsNothingChanges() = runTest {
    answers["chapters a"] = { page(1..15) }
    val sources = open()
    kept.keepSeason(1, Chain(Season(chapters = 5)))
    opened.value = detail(1, "One")
    sources.wait { it.sources.isNotEmpty() }
    sources.choose("a")
    val now = sources.wait { it.chapters.size == 15 }
    assertEquals(emptyList(), now.earlier + now.next)
    assertNull(now.seasonStart)
    assertFalse(now.sources.any { it.offsetEditable || it.onlyEarlier })
    assertNull(sources.offset("zzz"))
  }

  @Test
  fun theSheetSaysWhereTheOffsetComesFrom() = runTest {
    answers["chapters a"] = { page(1..15) }
    val sources = opened()
    sources.choose("a")
    sources.shows(5, 4, 3, 2, 1)
    val auto = assertNotNull(sources.offset("a"))
    assertNull(auto.own)
    assertEquals(10, auto.value)
    assertEquals("Use automatic (10)", auto.automaticLabel)
    assertEquals(
      "Automatic: numbering continues from Zero (10 chapters). Chapter 11 here is chapter 1 on AniList.",
      auto.note(10, custom = false),
    )
    assertEquals("Set by you. Chapters here are numbered as on AniList.", auto.note(0, custom = true))
    assertEquals("Set by you. Nothing here is this season yet.", auto.note(15, custom = true))
    sources.keepOffset("a", 12).join()
    assertEquals(12, sources.offset("a")?.own)
  }

  @Test
  fun eachReasonIsSaid() {
    fun note(reason: OffsetReason, offset: Int, vararg numbers: Double) =
      OffsetForm(SourceItem("a", "A", "A", "en", null, null), null, AutoOffset(offset, reason, "Zero"), numbers.toList())
        .note(offset, custom = false)
    val same = " Chapters here are numbered as on AniList."
    val moved = " Chapter 11 here is chapter 1 on AniList."
    assertEquals("Automatic: no earlier season to count.$same", note(OffsetReason.None, 0))
    assertEquals(
      "Automatic: AniList can't tell, and this page starts after Zero (10 chapters).$moved",
      note(OffsetReason.After, 10, 11.0),
    )
    assertEquals(
      "Automatic: AniList can't tell, and this page carries Zero's title (10 chapters).$moved",
      note(OffsetReason.Title, 10, 11.0),
    )
    assertEquals(
      "Automatic: this page ends where Zero does (10 chapters). Nothing here is this season yet.",
      note(OffsetReason.Prequel, 10, 10.0),
    )
    assertEquals("Automatic: numbering starts at 1 here.", note(OffsetReason.Restarts, 0, 5.0))
    assertEquals(
      "Automatic: AniList can't tell yet, so numbering starts at 1 here.",
      note(OffsetReason.Unsure, 0, 5.0),
    )
  }

  @Test
  fun aStepOffTheAutomaticIsTheUsers() {
    fun form(own: Int?) =
      OffsetForm(SourceItem("a", "A", "A", "en", null, null), own, AutoOffset(0, OffsetReason.Restarts), listOf(5.0))
    assertEquals("Use automatic (none)", form(null).automaticLabel)
    assertFalse(form(null).isCustom(0))
    assertTrue(form(null).isCustom(1))
    assertTrue(form(3).isCustom(0), "back at the automatic value, but still the user's")
    assertFalse(form(null).isChanged(0, custom = false))
    assertTrue(form(3).isChanged(0, custom = false))
    assertFalse(form(3).isChanged(3, custom = true))
  }
}
