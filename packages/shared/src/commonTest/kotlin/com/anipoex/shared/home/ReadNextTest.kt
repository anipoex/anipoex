package com.anipoex.shared.home

import com.anipoex.shared.library.CardStats
import com.anipoex.shared.library.Publication
import com.anipoex.shared.library.Work
import com.anipoex.shared.library.item
import com.anipoex.shared.search.Country
import com.anipoex.shared.search.SearchFormat
import com.anipoex.shared.search.SearchParams
import com.anipoex.shared.search.SearchSort
import com.anipoex.shared.search.Span
import com.anipoex.shared.tracking.FuzzyDay
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.ScoreScale
import kotlin.test.Test
import kotlin.test.assertEquals

private fun manga(
  id: Int,
  title: String = "Manga $id",
  genres: List<String> = listOf("Action"),
  status: Publication = Publication.Releasing,
  format: SearchFormat = SearchFormat.Manga,
  country: String = "KR",
  started: FuzzyDay = FuzzyDay(2020, 5, 1),
  chapters: Int? = 100,
  volumes: Int? = 10,
  trending: Int = 1,
  popularity: Int = 1,
  favourites: Int = 5,
  score: Int? = 70,
): Suggested {
  val work = Work(id, title, null, null, status, chapters, null, title, null, listOf("Pokémon $id"), genres)
  val item = work.item(CardStats("$score%", null, null, false, null), listed = false, art = null)
  return Suggested(work, item, format.raw, country, started, volumes, trending, popularity, favourites, score)
}

class ReadNextTest {
  private fun List<Pick>.ids() = map { it.id }

  @Test
  fun highScoresGoFirstThenTheOnesReadLast() {
    val entries =
      listOf(
        listed(1, read = 5, updated = 10),
        listed(2, read = 5, ListStatus.Completed, score = 8.0),
        listed(3, read = 5, updated = 30),
        listed(4, read = 5, score = 9.0),
        listed(5, read = 5, score = 7.0, updated = 90),
        listed(6, read = 0, score = 10.0),
        listed(7, read = 5, ListStatus.Dropped, score = 10.0),
        listed(8, read = 5, ListStatus.Rereading, updated = 20),
      )
    val picks = picks(entries, ScoreScale.Point10)
    assertEquals(listOf(4, 2, 3, 8, 1), picks.ids())
    assertEquals(listOf(0.9, 0.8, 0.8, 0.8, 0.8), picks.map { it.weight })
    // Until the scale is known a score can't be read.
    assertEquals(listOf(5, 3, 8, 1, 2, 4), picks(entries, null).ids())
  }

  @Test
  fun eightOutOfTenIsHighInAnyScale() {
    fun high(score: Double, scale: ScoreScale) = picks(listOf(listed(1, 5, score = score)), scale).isNotEmpty()
    assertEquals(listOf(true, false), listOf(80.0, 79.0).map { high(it, ScoreScale.Point100) })
    assertEquals(listOf(true, false), listOf(4.0, 3.0).map { high(it, ScoreScale.Point5) })
    assertEquals(listOf(true, false), listOf(3.0, 2.0).map { high(it, ScoreScale.Point3) })
  }

  @Test
  fun fiftyAreEnoughToLookThrough() =
    assertEquals(50, picks((1..90).map { listed(it, read = 1) }, ScoreScale.Point10).size)

  private fun pick(id: Int, score: Double = 0.0, weight: Double = 0.8) = Pick(id, "Manga $id", score, weight)

  @Test
  fun votesOfSeveralPicksAddUpAndTheBiggestIsTheReason() {
    val (ten, twenty, thirty) = listOf(manga(10), manga(20), manga(30))
    val first = Pick(1, "One", 10.0, 1.0)
    val second = Pick(2, "Two", 0.0, 0.8)
    val ranked =
      suggestions(
        listOf(
          first to listOf(Recommendation(ten, 100), Recommendation(twenty, 60)),
          second to listOf(Recommendation(twenty, 90), Recommendation(thirty, 10)),
        )
      )
    // 20 has 60 and 72, over the 100 of 10.
    assertEquals(listOf(20, 10, 30), ranked.map { it.manga.work.id })
    assertEquals(listOf(90 to 2, 100 to 1, 10 to 2), ranked.map { it.votes to it.because.id })
  }

  @Test
  fun aTieGoesToTheBetterScoreThenTheFirst() {
    val all = listOf(manga(12, score = 60), manga(11, score = 90), manga(10, score = null), manga(9, score = 60))
    val ranked = suggestions(listOf(pick(1) to all.map { Recommendation(it, 5) }))
    assertEquals(listOf(11, 9, 12, 10), ranked.map { it.manga.work.id })
  }

  @Test
  fun itSaysWhy() {
    fun why(score: Double, scale: ScoreScale?) =
      Suggestion(manga(1), votes = 214, because = Pick(2, "One", score, 1.0)).why(scale)
    assertEquals("You gave One a 9 · 214 agree", why(9.0, ScoreScale.Point10))
    assertEquals("You gave One an 8 · 214 agree", why(8.0, ScoreScale.Point10))
    assertEquals("You gave One an 8.5 · 214 agree", why(8.5, ScoreScale.Point10Decimal))
    assertEquals("You gave One an 85 · 214 agree", why(85.0, ScoreScale.Point100))
    assertEquals("You gave One a 100 · 214 agree", why(100.0, ScoreScale.Point100))
    assertEquals("Because you read One · 214 agree", why(0.0, ScoreScale.Point10))
    assertEquals("Because you read One · 214 agree", why(9.0, null))
  }

  private val ranked =
    listOf(
      manga(1),
      manga(
        2, "Alpha", listOf("Drama"), Publication.Finished, country = "JP", started = FuzzyDay(2010, 1, 1),
        chapters = 300, volumes = null, popularity = 50, favourites = 1, score = null,
      ),
      manga(
        3, "Xing Wu Shen Jue", format = SearchFormat.OneShot, country = "JP", started = FuzzyDay(2020, 9),
        chapters = null, volumes = 1, trending = 9, favourites = 90, score = 80,
      ),
    )

  private fun found(params: SearchParams) = ranked.narrowed(params.copy(recommended = true)).map { it.work.id }

  @Test
  fun theRankingStaysWithNothingToNarrow() {
    assertEquals(listOf(1, 2, 3), found(SearchParams()))
    assertEquals(listOf(1, 2, 3), found(SearchParams(sort = SearchSort.Relevance)))
  }

  @Test
  fun eachFilterNarrowsAsAniListsSearch() {
    assertEquals(listOf(2), found(SearchParams(genre = "Drama")))
    assertEquals(listOf(2), found(SearchParams(status = Publication.Finished)))
    assertEquals(listOf(1, 2), found(SearchParams(format = SearchFormat.Manga)))
    assertEquals(listOf(3), found(SearchParams(format = SearchFormat.OneShot)))
    assertEquals(listOf(2, 3), found(SearchParams(country = Country.Japan)))
    assertEquals(listOf(1, 3), found(SearchParams(year = 2020)))
    assertEquals(emptyList(), found(SearchParams(year = 2015)))
  }

  @Test
  fun aRangeKeepsBothEndsAndLeavesOutWhatIsNotKnown() {
    assertEquals(listOf(2), found(SearchParams(years = Span(2010, 2010))))
    assertEquals(listOf(1, 3), found(SearchParams(years = Span(2011, null))))
    assertEquals(listOf(1, 2), found(SearchParams(chapters = Span(100, 300))))
    assertEquals(emptyList(), found(SearchParams(chapters = Span(null, 99))))
    assertEquals(listOf(1, 3), found(SearchParams(volumes = Span(1, 10))))
  }

  @Test
  fun theTextIsLookedForInEveryName() {
    assertEquals(listOf(3), found(SearchParams("SHEN")))
    assertEquals(listOf(2), found(SearchParams("pokemon-2")))
    assertEquals(emptyList(), found(SearchParams("shen", country = Country.Korea)))
    assertEquals(emptyList(), found(SearchParams("murim")))
  }

  @Test
  fun itSortsByTheFieldATieInRankOrderAndNoValueLast() {
    fun by(sort: SearchSort) = found(SearchParams(sort = sort))
    assertEquals(listOf(3, 1, 2), by(SearchSort.Trending))
    assertEquals(listOf(2, 1, 3), by(SearchSort.Popularity))
    assertEquals(listOf(3, 1, 2), by(SearchSort.Score))
    assertEquals(listOf(3, 1, 2), by(SearchSort.Favorites))
    assertEquals(listOf(2, 1, 3), by(SearchSort.Title))
    assertEquals(listOf(3, 2, 1), by(SearchSort.Added))
    assertEquals(listOf(3, 1, 2), by(SearchSort.Released))
  }
}
