package com.anipoex.shared.sources

import com.anipoex.shared.detail.Chain
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlinx.coroutines.test.runTest
import okio.FileSystem
import okio.SYSTEM

private val ONE = Prequel(2, listOf("Season One"), 81)
private val ZERO = Prequel(3, listOf("Season Zero"), 12)

class SeasonStoreTest : SourcesSetup() {
  private fun file(name: String) = FileSystem.SYSTEM.read(folder / "$name.json") { readUtf8() }

  private fun write(name: String, text: String) {
    FileSystem.SYSTEM.createDirectories(folder)
    FileSystem.SYSTEM.write(folder / "$name.json") { writeUtf8(text) }
  }

  @Test
  fun aSeasonIsKeptAsTheExpoAppKeepsIt() = runTest {
    open()
    kept.keepSeason(1, Chain(Season(start = 5, chapters = 40, sequel = true, prequels = listOf(ONE))))
    val stored =
      """{"1":{"start":5,"chapters":40,"sequel":true,"prequels":[{"id":2,"titles":["Season One"],"chapters":81}]}}"""
    until { runCatching { file("prequels") }.getOrNull() == stored }
  }

  @Test
  fun onlyAMangaWithSomethingToCountIsKept() = runTest {
    open()
    kept.keepSeason(1, Chain(Season(start = 5, chapters = 40)))
    assertNull(kept.state.value.season(1))
    // Its total alone is where it ends.
    val ends = Season(chapters = 40, sequel = true)
    kept.keepSeason(1, Chain(ends))
    assertEquals(ends, kept.state.value.season(1))
    val before = kept.state.value
    kept.keepSeason(1, Chain(ends.copy()))
    assertEquals(before.seasons, kept.state.value.seasons)
    kept.keepSeason(1, Chain(Season(chapters = 40)))
    assertNull(kept.state.value.season(1))
  }

  @Test
  fun aShorterChainNeverReplacesOneThatKnowsMore() = runTest {
    open()
    val long = Season(prequels = listOf(ONE, ZERO))
    kept.keepSeason(1, Chain(long))
    kept.keepSeason(1, Chain(Season(prequels = listOf(ONE)), stoppedAt = 3))
    assertEquals(long, kept.state.value.season(1))
    // One that ends elsewhere is AniList's change.
    kept.keepSeason(1, Chain(Season(prequels = listOf(ONE)), stoppedAt = 9))
    assertEquals(listOf(ONE), kept.state.value.season(1)?.prequels)
  }

  @Test
  fun theFirstBuildsBareListIsRead() = runTest {
    write("prequels", """{"1":[{"id":2,"titles":["Season One"],"chapters":81}],"2":{"chapters":9,"sequel":true,"prequels":[]}}""")
    open()
    kept.loaded()
    assertEquals(Season(prequels = listOf(ONE)), kept.state.value.season(1))
    assertEquals(9, kept.state.value.season(2)?.end)
  }

  @Test
  fun theLastOffsetTakesItsRecordAway() = runTest {
    open()
    kept.keepOffset(1, "a", 81)
    kept.keepOffset(1, "b", 0)
    until { runCatching { file("chapter-offsets") }.getOrNull() == """{"1":{"a":81,"b":0}}""" }
    kept.keepOffset(1, "a", null)
    assertEquals(mapOf("b" to 0), kept.state.value.offsets(1))
    kept.keepOffset(1, "b", null)
    kept.keepOffset(1, "b", null)
    until { file("chapter-offsets") == "{}" }
  }
}
