package com.anipoex.shared.search

import com.anipoex.shared.library.Publication
import com.apollographql.apollo.api.Optional
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class SearchParamsTest {
  private val all =
    SearchParams(
      text = "moon",
      genre = "Drama",
      format = SearchFormat.OneShot,
      status = Publication.Releasing,
      country = Country.Korea,
      year = 2020,
      years = Span(2012, 2020),
      chapters = Span(85, 196),
      volumes = Span(null, 40),
      sort = SearchSort.Title,
    )

  @Test
  fun rangesLeaveTheBoundOut() {
    val asked = all.query(2)
    assertEquals(listOf(84, 197), listOf(asked.chaptersGreater, asked.chaptersLesser).map { it.getOrNull() })
    assertEquals(20119999, asked.startDateGreater.getOrNull())
    assertEquals(20210000, asked.startDateLesser.getOrNull())
    assertEquals<Any?>(Optional.Absent, asked.volumesGreater)
    assertEquals(41, asked.volumesLesser.getOrNull())
    assertEquals("2020%", asked.startDateLike.getOrNull())
    assertEquals("KR", asked.country.getOrNull())
    assertEquals(2, asked.page)
  }

  @Test
  fun withNothingChosenItListsAllByPopularity() {
    val asked = SearchParams().query(1)
    assertEquals<Any?>(Optional.Absent, asked.search)
    assertEquals<Any?>(Optional.Absent, asked.genre)
    assertEquals("POPULARITY_DESC", asked.sort.getOrNull()?.single()?.rawValue)
  }

  @Test
  fun aSideAtItsEndIsOpen() {
    assertNull(SearchRange.Chapters.span(0, 500))
    assertEquals(Span(85, null), SearchRange.Chapters.span(85, 500))
    assertEquals(Span(null, 40), SearchRange.Volumes.span(0, 40))
    assertNull(SearchRange.Years.span(1940, SearchRange.Years.max))
  }

  @Test
  fun endsTypedBackwardsAreTurnedAround() {
    assertEquals(Span(85, 196), SearchRange.Chapters.span(196, 85))
    assertEquals(Span(400, null), SearchRange.Chapters.span(900, 400))
  }

  @Test
  fun aSpanIsSaidInWords() {
    assertEquals("85–196 chapters", SearchRange.Chapters.label(Span(85, 196)))
    assertEquals("85+ chapters", SearchRange.Chapters.label(Span(85, null)))
    assertEquals("Up to 40 volumes", SearchRange.Volumes.label(Span(null, 40)))
    assertEquals("2012–2020", SearchRange.Years.label(Span(2012, 2020)))
    assertEquals("From 2012", SearchRange.Years.label(Span(2012, null)))
    assertEquals("Until 2012", SearchRange.Years.label(Span(null, 2012)))
    assertEquals("Any", SearchRange.Years.label(null))
  }

  @Test
  fun relevanceNeedsText() {
    assertEquals(SearchSort.Relevance, SearchParams("moon").order)
    assertEquals(SearchSort.Popularity, SearchParams().order)
    assertEquals(SearchSort.Popularity, SearchParams(sort = SearchSort.Relevance).order)
    assertEquals(SearchSort.Score, SearchParams("moon", sort = SearchSort.Score).order)
    assertEquals(SearchSort.entries, SearchParams("moon").sorts)
    assertEquals(SearchSort.entries - SearchSort.Relevance, SearchParams().sorts)
  }

  /** Their own order is one too. */
  @Test
  fun recommendationsHaveRelevanceWithoutText() {
    val forYou = SearchParams(recommended = true)
    assertEquals(SearchSort.Relevance, forYou.order)
    assertEquals(SearchSort.entries, forYou.sorts)
    assertEquals(listOf("For you"), forYou.removable.map { it.label })
    assertEquals(SearchParams("moon"), forYou.copy(text = "moon").removable.single().without)
    assertEquals(forYou, forYou.copy(year = 2020).unfiltered())
  }

  @Test
  fun clearingTheFiltersKeepsTheRest() {
    val rest = SearchParams("moon", "Drama", SearchFormat.OneShot, sort = SearchSort.Title)
    assertEquals(rest, all.unfiltered())
    assertEquals(6, all.filters.size)
    assertEquals(0, rest.filters.size)
  }

  @Test
  fun aFilterIsTakenOffAlone() {
    val labels =
      listOf("Drama", "Releasing", "South Korea", "2020", "2012–2020", "85–196 chapters", "Up to 40 volumes")
    assertEquals(labels, all.removable.map { it.label })
    assertEquals(all.copy(status = null), all.removable[1].without)
    assertEquals(all.copy(chapters = null), all.removable[5].without)
  }
}
