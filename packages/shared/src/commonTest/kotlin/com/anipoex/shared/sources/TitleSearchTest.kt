package com.anipoex.shared.sources

import com.anipoex.shared.extensions.SourceManga
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest

class TitleSearchTest : SourcesSetup() {
  private fun SourcesState.cards(source: String) = rail(source)?.cards.orEmpty().map { it.title }

  private suspend fun Sources.finds(source: String, vararg titles: String) =
    wait { it.rail(source)?.loading == false && it.cards(source) == titles.toList() }

  private suspend fun TestScope.opened(vararg titles: String = arrayOf("One")): EngineSources {
    opened.value = detail(1, *titles)
    return open().also { it.wait { now -> now.sources.isNotEmpty() } }
  }

  @Test
  fun everySourceAskedShowsItLoadsAndThenItsResults() = runTest {
    val go = CompletableDeferred<Unit>()
    answers["search a"] = { go.await(); found("Uno", "Dos") }
    val sources = opened()
    sources.searchTitles(listOf("a"))
    val now = sources.wait { it.title != null }
    assertEquals("One", now.title?.text)
    assertEquals(true, now.rail("a")?.loading)
    assertNull(now.rail("b"))
    go.complete(Unit)
    assertEquals(listOf(null, null), sources.finds("a", "Uno", "Dos").rail("a")?.cards?.map { it.mark })
    assertEquals(listOf("a One"), queries)
  }

  @Test
  fun atMostThreeSourcesAreSearchedAtOnce() = runTest {
    val ids = listOf("a", "b", "c", "d")
    installed.value = ids.map { extension(it) }
    val go = CompletableDeferred<Unit>()
    ids.forEach { answers["search $it"] = { go.await(); found("Uno") } }
    val sources = opened()
    sources.searchTitles(ids)
    until { queries.size == 3 }
    settle()
    assertEquals(3, queries.size)
    go.complete(Unit)
    sources.finds("d", "Uno")
  }

  @Test
  fun aNewTitleReplacesTheResultsOfEverySource() = runTest {
    listOf("a", "b").forEach { answers["search $it"] = { found(queries.last().substringAfter(' ') + " found") } }
    val sources = opened()
    sources.searchTitles(listOf("a"))
    sources.finds("a", "One found")
    sources.searchTitles(listOf("b"))
    sources.finds("b", "One found")
    sources.searchTitle("  Uno ")
    sources.finds("a", "Uno found")
    assertEquals("Uno", sources.finds("b", "Uno found").title?.text)
    // One added later is searched for the same title.
    sources.stopTitles("b")
    sources.wait { it.rail("b") == null }
    sources.searchTitles(listOf("b"))
    sources.finds("b", "Uno found")
    queries.clear()
    sources.searchTitle(" ")
    settle()
    assertEquals(emptyList(), queries)
    sources.stopTitles("a")
    sources.stopTitles("b")
    sources.wait { it.title == null }
    sources.searchTitles(listOf("a"))
    assertEquals("Uno", sources.wait { it.title != null }.title?.text)
  }

  @Test
  fun anAnswerToTheLastTitleIsIgnored() = runTest {
    val late = CompletableDeferred<Unit>()
    answers["search a"] = { if (queries.last() == "a One") { late.await(); found("Late") } else found("Uno") }
    val sources = opened()
    sources.searchTitles(listOf("a"))
    until { queries.size == 1 }
    sources.searchTitle("Uno")
    sources.finds("a", "Uno")
    late.complete(Unit)
    settle()
    assertEquals(listOf("Uno"), sources.state.value.cards("a"))
  }

  @Test
  fun moreAddsOnlyWhatIsNotListed() = runTest {
    val go = CompletableDeferred<Unit>()
    answers["search a"] = {
      if (queries.last().endsWith("p2")) { go.await(); found("Dos", "Tres", "Tres", more = true) }
      else if (queries.last().endsWith("p3")) found("Uno", more = true)
      else found("Uno", "Dos", more = true)
    }
    val sources = opened()
    sources.searchTitles(listOf("a"))
    assertEquals(true, sources.finds("a", "Uno", "Dos").rail("a")?.more)
    sources.moreTitles("a")
    until { queries.size == 2 }
    sources.moreTitles("a")
    settle()
    go.complete(Unit)
    assertEquals(true, sources.finds("a", "Uno", "Dos", "Tres").rail("a")?.more)
    assertEquals(listOf("a One", "a One p2"), queries)
    // A source that repeats itself would be asked for ever.
    sources.moreTitles("a")
    sources.wait { it.rail("a")?.more == false }
  }

  @Test
  fun aPageThatFailsKeepsWhatIsListed() = runTest {
    var broken = true
    answers["search a"] = {
      if (queries.last().endsWith("p2")) if (broken) error("HTTP 500") else found("Dos") else found("Uno", more = true)
    }
    val sources = opened()
    sources.searchTitles(listOf("a"))
    sources.finds("a", "Uno")
    sources.moreTitles("a")
    until { queries.size == 2 }
    val now = sources.wait { it.rail("a")?.loadingMore == false }.rail("a")
    assertEquals(listOf("Uno"), now?.cards?.map { it.title })
    assertEquals(false, now?.failed)
    broken = false
    sources.moreTitles("a")
    sources.finds("a", "Uno", "Dos")
  }

  @Test
  fun aSourceThatFailsSaysSoAndCanBeAskedAgain() = runTest {
    answers["search a"] = { error("HTTP 403") }
    answers["search b"] = { found() }
    val sources = opened()
    sources.searchTitles(listOf("a", "b"))
    assertEquals(false, sources.wait { it.rail("a")?.failed == true }.rail("a")?.empty)
    assertEquals(false, sources.wait { it.rail("b")?.empty == true }.rail("b")?.failed)
    answers["search a"] = { found("Uno") }
    sources.searchTitles(listOf("a"))
    sources.finds("a", "Uno")
  }

  @Test
  fun theCurrentPageComesFirstWithItsCover() = runTest {
    val sources = opened()
    sources.rescan("a").join()
    answers["search a"] = {
      val cover = "https://example.org/1.jpg"
      """{"mangas":[{"url":"/m/x","title":"Other"},{"url":"/m/One","title":"One","thumbnailUrl":"$cover"}]}"""
    }
    sources.searchTitles(listOf("a"))
    val cards = sources.finds("a", "One", "Other").rail("a")?.cards.orEmpty()
    assertEquals(listOf(Mark.Current, null), cards.map { it.mark })
    assertEquals("https://example.org/1.jpg", cards[0].cover)
    assertEquals("One, current match", cards[0].spoken)
  }

  @Test
  fun theClosestTitleIsSuggestedOnlyWithoutAMatch() {
    fun closest(vararg results: String) =
      bestSimilar(results.map { SourceManga("/$it", it) }, listOf("Silent Harbor"))?.title
    assertEquals("The Silent Harbour", closest("Paper Moon", "The Silent Harbour"))
    assertNull(closest("Paper Moon", "Iron Garden"))
    // One equal to a title is a match, not a suggestion.
    assertNull(closest("Silent Harbor", "Silent Harbour"))
    assertNull(closest())
  }

  @Test
  fun aSuggestionIsMarked() = runTest {
    answers["search a"] = { found("Paper Moon", "The Silent Harbour") }
    val sources = opened("Silent Harbor")
    sources.searchTitles(listOf("a"))
    val marks = sources.finds("a", "Paper Moon", "The Silent Harbour").rail("a")?.cards?.map { it.mark }
    assertEquals(listOf(null, Mark.Similar), marks)
  }

  @Test
  fun presetsCountOnlyTheSourcesNotSearching() = runTest {
    installed.value = listOf("a", "b", "c").map { extension(it) }
    answers["search b"] = { found() }
    answers["search c"] = { error("HTTP 500") }
    val sources = opened()
    sources.scan().join()
    val scanned = sources.wait { it.excluded.isNotEmpty() }
    assertEquals(
      listOf("Search unmatched (1)" to listOf("b"), "Search excluded (1)" to listOf("b"), "Search all (3)" to 3),
      scanned.presets.map { it.label to if (it.sources.size == 3) 3 else it.sources },
    )
    assertNull(scanned.stopSearching)
    sources.searchTitles(listOf("b"))
    val now = sources.wait { it.title != null }
    assertEquals(listOf("Add all (+2)"), now.presets.map { it.label })
    assertEquals("Stop searching (1)", now.stopSearching)
    // The field holds the title, not a source's name.
    assertEquals(now, now.find("zzz"))
    sources.stopTitles()
    assertTrue(sources.wait { it.title == null }.excluded.all { it.rail == null })
  }

  @Test
  fun sourcesWithResultsComeFirst() = runTest {
    installed.value = "abcde".map { extension("$it") }
    val go = CompletableDeferred<Unit>()
    answers["search b"] = { error("HTTP 500") }
    answers["search c"] = { go.await(); found("Two") }
    answers["search d"] = { found() }
    answers["search e"] = { found("Two") }
    val sources = opened()
    fun SourcesState.order() = this.sources.joinToString("") { it.source.id }
    sources.wait { it.order() == "abcde" }
    sources.searchTitles(listOf("b", "c", "d", "e"))
    sources.wait { it.order() == "ecbda" }
    go.complete(Unit)
    sources.wait { it.order() == "cebda" }
    sources.stopTitles()
    sources.wait { it.order() == "abcde" }
  }

  @Test
  fun theTitlesToSearchAreEachOnce() = runTest {
    val sources = opened("One: The Long Way", "one the long way", "Uno")
    sources.searchTitles(listOf("a"))
    assertEquals(listOf("One: The Long Way", "Uno", "The Long Way"), sources.wait { it.title != null }.title?.choices)
  }

  @Test
  fun openingAnotherMangaEndsTheSearch() = runTest {
    val sources = opened()
    sources.searchTitles(listOf("a"))
    sources.wait { it.title != null }
    opened.value = detail(2, "Two")
    sources.state.first { it.title == null }
    opened.value = detail(1, "One")
    testScheduler.advanceUntilIdle()
    assertNull(sources.state.value.title)
  }
}
