package com.anipoex.shared.library

import com.anipoex.shared.library.SortBy.Chapters
import com.anipoex.shared.library.SortBy.Score
import com.anipoex.shared.library.SortBy.Title
import com.anipoex.shared.tracking.TrackingForm
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

private fun manga(
  id: Int,
  title: String?,
  synonym: String? = null,
  read: Int = 0,
  total: Int? = null,
  score: Double? = null,
  publication: Publication = Publication.Releasing,
  genre: String = "Action",
) =
  Entry(
    work =
      Work(
        id = id,
        title = title,
        cover = null,
        color = null,
        publication = publication,
        chapters = total,
        english = null,
        romaji = null,
        native = null,
        synonyms = listOfNotNull(synonym),
        genres = listOf(genre),
      ),
    form = TrackingForm(progress = read, score = score ?: 0.0),
    key = null,
    updatedAt = null,
    createdAt = null,
  )

private fun List<Entry>.titles(search: String = "", genre: String? = null, options: ListOptions = ListOptions()) =
  browse(search, genre, options).map { it.title }

class BrowseTest {
  @Test
  fun everyWordMatchesInAnyOrder() {
    val list = listOf(manga(1, "The Former Supreme", "Old Master"), manga(2, "Supreme"))
    assertEquals(listOf("The Former Supreme"), list.titles("the  SUPREME "))
    assertEquals(listOf("The Former Supreme"), list.titles("master old"))
    assertEquals(emptyList(), list.titles("former master"), "words of two different titles")
    assertEquals(2, list.titles("  ").size)
  }

  @Test
  fun aGenreAndTheFiltersAddUp() {
    val list =
      listOf(
        manga(1, "a", read = 3, publication = Publication.Finished),
        manga(2, "b", publication = Publication.Finished),
        manga(3, "c", read = 1, genre = "Drama"),
      )
    assertEquals(listOf("a", "b"), list.titles(genre = "Action"))
    assertEquals(listOf("a"), list.titles(options = ListOptions(started = Tri.Include, completed = Tri.Include)))
    assertEquals(listOf("b"), list.titles(options = ListOptions(started = Tri.Exclude)))
    assertEquals(listOf("c"), list.titles(options = ListOptions(completed = Tri.Exclude)))
  }

  @Test
  fun sortIgnoresCaseAndAccents() {
    val list = listOf(manga(1, "berry"), manga(2, "Ábaco"), manga(3, "Cat"))
    assertEquals(listOf("Ábaco", "berry", "Cat"), list.titles())
    assertEquals(listOf("Cat", "berry", "Ábaco"), list.titles(options = ListOptions(ascending = false)))
  }

  @Test
  fun missingValuesGoLastBothWays() {
    val list = listOf(manga(1, "a"), manga(2, "b", total = 10), manga(3, "c", total = 5), manga(4, null, total = 1))
    fun by(sort: SortBy, ascending: Boolean) = list.titles(options = ListOptions(sort = sort, ascending = ascending))
    assertEquals(listOf("", "c", "b", "a"), by(Chapters, true))
    assertEquals(listOf("b", "c", "", "a"), by(Chapters, false))
    assertEquals(listOf("a", "b", "c", ""), by(Title, true))
    assertEquals(listOf("c", "b", "a", ""), by(Title, false))
  }

  @Test
  fun tiesGoByTitleThenId() {
    val list = listOf(manga(3, "b", score = 7.0), manga(2, "a", score = 7.0), manga(1, "b", score = 7.0))
    val sorted = list.browse("", null, ListOptions(sort = Score, ascending = false))
    assertEquals(listOf(2, 1, 3), sorted.map { it.id })
  }

  @Test
  fun aCardsProgress() {
    val known = manga(1, "Title", read = 12, total = 40, publication = Publication.Finished).item
    assertEquals("c.12/40", known.progress)
    assertEquals(0.3f, known.fraction)
    assertEquals("Title, Finished, 12 of 40 chapters read", known.spoken)

    val open = manga(1, "Title", read = 12).item
    assertEquals("c.12", open.progress)
    assertNull(open.fraction)
    assertEquals("Title, Releasing, 12 chapters read", open.spoken)
    assertEquals(1f, manga(1, "Title", read = 41, total = 40).item.fraction)
  }
}
