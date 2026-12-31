package com.anipoex.shared.library

import com.anipoex.shared.Memory
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class ListOptionsTest {
  @Test
  fun optionsSurviveARestart() {
    val chosen =
      ListOptions(Tri.Include, Tri.Exclude, Tri.Include, SortBy.Score, true, -1, TitlePosition.Over, false, Tri.Exclude)
    val saved = Memory()
    SavedListOptions(saved).set(chosen)
    assertEquals(chosen, SavedListOptions(saved).state.value)
  }

  @Test
  fun unreadableOptionsFallBackOneByOne() {
    fun read(vararg values: Pair<String, String>) = SavedListOptions(Memory(*values)).state.value
    assertEquals(ListOptions(), read())
    assertEquals(ListOptions(), read("mangaList" to "{", "device.mangaList" to "[1]"))
    assertEquals(
      ListOptions(started = Tri.Include, title = TitlePosition.Below),
      read(
        "mangaList" to """{"density":4,"title":"below"}""",
        "device.mangaList" to """{"filters":{"started":"include","completed":true},"sort":{"by":"downloaded"}}""",
      ),
    )
    assertEquals(
      ListOptions(sort = SortBy.Score, ascending = false),
      read("device.mangaList" to """{"sort":{"by":"score","ascending":"no"}}"""),
    )
  }

  @Test
  fun theOrderInUseTurnsAround() {
    val byScore = ListOptions().sortedBy(SortBy.Score)
    assertEquals(ListOptions(sort = SortBy.Score, ascending = false), byScore)
    assertTrue(byScore.sortedBy(SortBy.Score).ascending)
    assertEquals(ListOptions(), byScore.sortedBy(SortBy.Title))
  }

  @Test
  fun aFilterKnowsItIsOn() {
    val filtered = ListOptions(sort = SortBy.Score, completed = Tri.Exclude)
    assertTrue(filtered.filtered)
    assertFalse(filtered.unfiltered().filtered)
    assertEquals(SortBy.Score, filtered.unfiltered().sort)
    val kept = ListOptions(downloaded = Tri.Include)
    assertEquals(true to ListOptions(), kept.filtered to kept.unfiltered())
    assertEquals(listOf(Tri.Include, Tri.Exclude, Tri.Any), Tri.entries.map { it.next })
  }

  @Test
  fun columnsFollowThePane() {
    assertEquals(listOf(4, 4, 5, 7), listOf(320, 412, 630, 963).map { ListOptions().columns(it) })
    assertEquals(2, ListOptions(density = -1).columns(412))
  }
}
