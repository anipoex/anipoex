package com.anipoex.shared.detail

import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.Device
import com.anipoex.shared.anilist.FakeAniList
import com.anipoex.shared.anilist.offline
import com.anipoex.shared.sources.Prequel
import com.anipoex.shared.sources.Season
import com.apollographql.apollo.api.http.HttpResponse
import com.apollographql.apollo.exception.ApolloException
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive

internal fun date(year: Int?, month: Int? = null, day: Int? = null) =
  """{"__typename":"FuzzyDate","year":$year,"month":$month,"day":$day}"""

internal fun related(
  relation: String,
  id: Int,
  chapters: Int? = null,
  start: String = date(null),
  end: String = date(null),
  type: String = "MANGA",
  format: String = "MANGA",
  status: String = "FINISHED",
) =
  """{"__typename":"MediaEdge","relationType":"$relation","node":{"__typename":"Media","id":$id,"type":"$type",
  "format":"$format","chapters":$chapters,"status":"$status","genres":[],
  "coverImage":{"__typename":"MediaCoverImage","large":"$id.jpg","extraLarge":null,"color":null},"title":{"__typename":"MediaTitle",
  "userPreferred":"Romaji $id","romaji":"Romaji $id","english":null,"native":"Native $id"},
  "synonyms":["Alt $id"],"startDate":$start,"endDate":$end}}"""

internal fun relations(vararg edges: String) =
  ""","relations":{"__typename":"MediaConnection","edges":[${edges.joinToString()}]}"""

class PrequelsTest {
  /** What each manga is related to; the open one is 1. */
  private val related = mutableMapOf<Int, String>()
  private var start = date(2020)
  private var status = "FINISHED"
  private lateinit var aniList: FakeAniList

  private fun answer(operation: String): HttpResponse {
    val id = aniList.variables.getValue(operation).getValue("id").jsonPrimitive.int
    return page(id, more = related[id] ?: relations(), start = start, status = status)
  }

  private suspend fun chain(): Chain {
    aniList = FakeAniList(::answer)
    val client = AniList(Device(), aniList)
    return chain(client.manga("abc", 1)) { client.prequels("abc", it) }
  }

  private val Season.ids
    get() = prequels.map { it.id }

  @Test
  fun aPrequelIsKeptWithItsTitlesAndDates() = runTest {
    related[1] = relations(related("PREQUEL", 2, 81, date(2016, 3), date(2018, 3, 9)))
    val chain = chain()
    val titles = listOf("Romaji 2", "Native 2", "Alt 2")
    assertEquals(listOf(Prequel(2, titles, 81, start = 1_456_790_400_000, end = 1_520_553_600_000)), chain.season.prequels)
    assertEquals(1_577_836_800_000, chain.season.start)
    assertNull(chain.stoppedAt)
  }

  @Test
  fun novelsOneShotsAndLaterSpinOffsAreNoPrequel() = runTest {
    related[1] =
      relations(
        related("SEQUEL", 3, 10),
        related("PREQUEL", 4, 5, type = "ANIME", format = "TV"),
        related("PREQUEL", 5, 9, format = "NOVEL"),
        related("PREQUEL", 6, 1, format = "ONE_SHOT"),
        related("PREQUEL", 7, 47, date(2021)),
        related("PREQUEL", 2, 81, date(2018)),
      )
    assertEquals(listOf(2), chain().season.ids)
  }

  @Test
  fun theChainStopsAtThreeAndAtOneWithoutATotal() = runTest {
    for (id in 1..5) related[id] = relations(related("PREQUEL", id + 1, 10 * id))
    val chain = chain()
    assertEquals(listOf(2, 3, 4), chain.season.ids)
    assertEquals(2, aniList.asked.count { it == "Prequels" })
    related[2] = relations(related("PREQUEL", 3))
    val short = chain()
    assertEquals(listOf(2) to 3, short.season.ids to short.stoppedAt)
  }

  @Test
  fun aLoopInTheRelationsEnds() = runTest {
    related[1] = relations(related("PREQUEL", 2, 10))
    related[2] = relations(related("PREQUEL", 1, 20))
    assertEquals(listOf(2, 1, 2), chain().season.ids)
  }

  @Test
  fun onlyAFinishedMangaHasATotalAndAnEnd() = runTest {
    related[1] = relations(related("SEQUEL", 2))
    assertEquals(40 to true, chain().season.run { chapters to sequel })
    related[1] = relations(related("SEQUEL", 2, format = "NOVEL"), related("SEQUEL", 3, type = "ANIME"))
    assertEquals(40 to null, chain().season.run { chapters to sequel })
    related[1] = relations(related("SEQUEL", 2))
    status = "RELEASING"
    assertEquals(null to null, chain().season.run { chapters to sequel })
  }

  @Test
  fun aPrequelThatDoesNotAnswerIsAnError() = runTest {
    related[1] = relations(related("PREQUEL", 2, 81))
    aniList = FakeAniList { if (it == "Prequels") offline() else answer(it) }
    val client = AniList(Device(), aniList)
    assertFailsWith<ApolloException> { chain(client.manga("abc", 1)) { client.prequels("abc", it) } }
  }
}
