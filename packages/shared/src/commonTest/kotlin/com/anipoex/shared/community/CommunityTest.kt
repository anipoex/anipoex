package com.anipoex.shared.community

import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.Device
import com.anipoex.shared.anilist.FakeAniList
import com.anipoex.shared.detail.page
import com.anipoex.shared.tracking.ListStatus
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlinx.coroutines.test.runTest

private const val FIGURES =
  ""","weightedScore":72,"popularity":120400,"favourites":0,
  "rankings":[{"__typename":"MediaRank","rank":40,"type":"POPULAR","allTime":true},
  {"__typename":"MediaRank","rank":3,"type":"RATED","allTime":false}],
  "stats":{"__typename":"MediaStats","statusDistribution":[
  {"__typename":"StatusDistribution","status":"PLANNING","amount":300},
  {"__typename":"StatusDistribution","status":"CURRENT","amount":696},
  {"__typename":"StatusDistribution","status":"DROPPED","amount":4}]}"""

private fun rankings(vararg ranks: Triple<Int, String, Boolean>) =
  ranks.joinToString(prefix = ""","rankings":[""", postfix = "]") { (rank, type, allTime) ->
    """{"__typename":"MediaRank","rank":$rank,"type":"$type","allTime":$allTime}"""
  }

class CommunityTest {
  private suspend fun community(more: String) = AniList(Device(), FakeAniList { page(more = more) }).manga("abc", 1).community()

  @Test
  fun theFiguresSkipWhatIsMissing() = runTest {
    val community = community(FIGURES)!!
    assertEquals(listOf("72%", "120k", "#40"), community.figures.map { it.value })
    assertEquals(listOf(Band.Fair, null, null), community.figures.map { it.band })
    assertEquals("120 thousand members, have it on an AniList list", community.figures[1].spoken)
    assertEquals("Most popular" to "#40 of all time on AniList", community.figures[2].run { label to note })
  }

  @Test
  fun theSharesKeepTheirOrderAndSayTinyOnes() = runTest {
    val community = community(FIGURES)!!
    assertEquals(listOf(ListStatus.Reading, ListStatus.Planning, ListStatus.Dropped), community.shares.map { it.status })
    assertEquals("Reading 70%, Planning 30%, Dropped <1%", community.sharesSpoken)
  }

  @Test
  fun theSharesAddUpTo100() {
    assertEquals(listOf(33, 33, 34), roundTo100(listOf(.333, .333, .334)))
    assertEquals(listOf(13, 12, 75), roundTo100(listOf(.125, .125, .75)))
    assertEquals(listOf(100, 0), roundTo100(listOf(.996, .004)))
  }

  @Test
  fun ratedWinsATieAndPast100IsHidden() = runTest {
    val tie = rankings(Triple(5, "POPULAR", true), Triple(5, "RATED", true), Triple(1, "RATED", false))
    assertEquals(FigureKind.TopRated to "#5", community(tie)!!.figures.single().run { kind to value })
    assertNull(community(rankings(Triple(101, "RATED", true))))
  }

  @Test
  fun theScoreTakesItsBand() {
    assertEquals(listOf(Band.Poor, Band.Fair, Band.Fair, Band.Good), listOf(59, 60, 74, 75).map(Band::of))
  }

  @Test
  fun countsAreShort() {
    val counts = listOf(950, 1_000, 1_299, 12_900, 120_400, 1_250_000)
    assertEquals(listOf("950", "1k", "1.2k", "12k", "120k", "1.2M"), counts.map(::compactCount))
  }

  @Test
  fun withNoFiguresThereIsNothingToOpen() = runTest {
    assertNull(community(""))
  }
}
