package com.anipoex.shared.sources

import com.anipoex.shared.extensions.Source
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlinx.serialization.json.Json

private val SOURCE = SourceItem("12", "Example", "Example", "en", null, null)

private fun rows(vararg numbers: Double) = numbers.map { ChapterRow("/$it", it, "", "", null, null) }

private fun probe(latest: Double, gaps: List<Int>? = null) =
  Probe("x", "x", latest, count = 1, matched = true, errored = false, gaps = gaps, updatedAt = 1)

private const val MINUTE = 60_000L

class ProbeTest {
  /** The Expo app's shape, which it syncs. */
  @Test
  fun aProbeIsWrittenAsTheExpoAppDoes() {
    val found = toProbe(SOURCE, ProbeRead.Chapters(rows(1.0, 12.5, 10.0)), 5)
    assertEquals(
      """{"provider":"12","providerName":"Example","latest":12.5,"count":3,"matched":true,"errored":false,""" +
        """"gaps":[11,9,8,7,6,5,4,3,2],"offset":0,"updatedAt":5}""",
      Json.encodeToString(found),
    )
  }

  @Test
  fun aReadWithNothingToReadIsNoMatch() {
    val none = Probe("12", "Example", 0.0, count = 0, matched = false, errored = false, updatedAt = 5)
    assertEquals(none, toProbe(SOURCE, ProbeRead.NoMatch, 5))
    assertEquals(none, toProbe(SOURCE, ProbeRead.Chapters(emptyList()), 5))
    assertEquals(none.copy(errored = true, error = "HTTP 403"), toProbe(SOURCE, ProbeRead.Failed("HTTP 403"), 5))
    assertEquals(0.0, toProbe(SOURCE, ProbeRead.Chapters(rows(-1.0, -1.0)), 5).latest, "unnumbered rows don't count")
  }

  @Test
  fun onlyTheNewestGapsAreKept() {
    assertEquals(List(20) { 499 - it }, chapterGaps(listOf(1.0, 500.0)))
    assertEquals(emptyList(), chapterGaps(listOf(1.0, 2.0, 2.5, 3.0)))
    assertEquals(20, chapterGaps(listOf(1e300)).size, "a number no manga has")
  }

  private fun order(read: Int, probes: Map<String, Probe>, vararg sources: Pair<String, String>) =
    sources
      .map { (id, lang) -> SourceItem(id, id, id, lang, null, null) }
      .sortedWith(bestFirst(probes, Ranking(read, emptySet(), listOf("es", "en"))))
      .joinToString("") { it.id }

  @Test
  fun theSourceThatReachesFurthestComesFirst() {
    assertEquals("ba", order(0, mapOf("a" to probe(40.0), "b" to probe(42.0)), "a" to "en", "b" to "en"))
    assertEquals("ab", order(0, mapOf("a" to probe(42.0), "b" to probe(42.5)), "b" to "en", "a" to "en"), "a tie")
    assertEquals("ba", order(0, mapOf("b" to probe(0.0)), "a" to "en", "b" to "en"), "one not scanned goes after")
  }

  @Test
  fun aSourceStopsAtItsFirstGapPastTheProgress() {
    val gap = mapOf("a" to probe(128.0, listOf(127)), "b" to probe(126.0))
    assertEquals("ba", order(124, gap, "a" to "en", "b" to "en"))
    assertEquals("ab", order(127, gap, "b" to "en", "a" to "en"), "the reader is past it")
    val same = mapOf("a" to probe(128.0, listOf(127)), "b" to probe(130.0, listOf(127)))
    assertEquals("ba", order(124, same, "a" to "en", "b" to "en"), "every source has it")
  }

  @Test
  fun aTieGoesByLanguageThenName() {
    val tied = listOf("a", "b", "c").associateWith { probe(42.0) }
    assertEquals("cba", order(0, tied, "a" to "all", "b" to "en", "c" to "es-419"))
    assertEquals("ab", order(0, tied, "b" to "en", "a" to "en"))
  }

  private fun status(probe: Probe?, read: Int, now: Long = 1) =
    sourceStatus(probe, read, now).run { "$label $tone ${chapter.orEmpty()} ${age?.compact.orEmpty()}".trim() }

  @Test
  fun aRowSaysWhatItsProbeFound() {
    assertEquals("not scanned Neutral", status(null, 0))
    assertEquals("+234 Good c.252 now", status(probe(252.0), 18))
    assertEquals("+0 Neutral c.18 now", status(probe(18.0), 18))
    assertEquals("+4 Good c.133 now", status(probe(133.0, listOf(132, 131, 130, 129)), 124))
    assertEquals("-5 Warning c.185 now", status(probe(185.0), 190))
    assertEquals("-1 Warning c.189.5 now", status(probe(189.5), 190))
    assertEquals("+0 Info c.180 now", status(probe(180.0), 190), "far behind")
    assertEquals("error Bad  now", status(toProbe(SOURCE, ProbeRead.Failed("x"), 1), 0))
    assertEquals("no match Warning  now", status(toProbe(SOURCE, ProbeRead.NoMatch, 1), 0))
  }

  @Test
  fun aloudTheShorthandIsWords() {
    fun spoken(probe: Probe?, read: Int, minutes: Long = 0) = sourceStatus(probe, read, 1 + minutes * MINUTE).spoken
    assertEquals("12 new, chapter 12, 1 minute ago", spoken(probe(12.0), 0, 1))
    assertEquals("5 behind, chapter 185, just now", spoken(probe(185.0), 190))
    assertEquals("not scanned", spoken(null, 0))
  }

  @Test
  fun onlyAnotherSourceAWholeChapterFurtherIsAhead() {
    fun ahead(own: Double, other: Double, read: Int) =
      switches(listOf(SOURCE, SOURCE.copy(id = "2")), "12", own.toInt(), Judged(), mapOf("2" to probe(other)), read)
        .single()
        .ahead
    assertEquals(3, ahead(10.0, 13.0, 5))
    assertEquals(1, ahead(10.0, 13.0, 12), "counted from what is read")
    assertEquals(0, ahead(140.0, 140.5, 5))
  }

  @Test
  fun aSwitchIsOfferedOnlyToASourceThatHasTheManga() {
    val sources = List(9) { SOURCE.copy(id = "$it") }
    val failed = probe(90.0).copy(errored = true, matched = false)
    val probes = (0..7).associate { "$it" to probe(it + 1.0) } + ("7" to failed)
    assertEquals(listOf("6", "5", "4", "3", "2"), switches(sources, "0", 1, Judged(), probes, 0).map { it.source.id })
    assertNull(switches(sources, "0", 1, Judged(), emptyMap(), 0).firstOrNull())
  }
}

class SourceItemTest {
  private fun ext(name: String, vararg sources: Pair<String, String>, home: String? = null) =
    com.anipoex.shared.extensions.InstalledExtension(
      name, name, "1", "k", "data:,$name", sources.map { (id, lang) -> Source(id, name, lang, home) },
    )

  private val multi = ext("Multi", "m-en" to "en", "m-es" to "es", "m-fr" to "fr", "m-all" to "all")
  private val spanish = ext("Spanish", "s-es" to "es-419")
  private val english = ext("English", "e-en" to "en")

  private fun offered(vararg installed: com.anipoex.shared.extensions.InstalledExtension, chosen: String? = null) =
    offered(installed.toList(), chosen).map { it.id }

  @Test
  fun aNameCarriesItsLanguageWhenThereAreSeveral() {
    val item = offered(listOf(multi), null).first()
    assertEquals(SourceItem("m-en", "Multi (EN)", "Multi", "en", "data:,Multi", null), item)
    assertEquals("Spanish", offered(listOf(spanish), null).single().name)
  }

  @Test
  fun multiOffersOnlyTheLanguagesOfTheOthers() {
    assertEquals(listOf("m-en", "m-es", "m-all", "s-es", "e-en"), offered(multi, spanish, english))
    assertEquals(listOf("m-en", "m-all", "e-en"), offered(multi, english))
    assertEquals(listOf("m-en", "m-es", "m-fr", "m-all"), offered(multi), "alone, all of them")
  }

  @Test
  fun aChosenSourceStaysThoughItsLanguageIsHidden() {
    assertEquals(listOf("m-en", "m-all", "e-en", "m-fr"), offered(multi, english, chosen = "m-fr"))
    assertEquals(listOf("m-en", "m-all", "e-en"), offered(multi, english, chosen = "gone"))
  }

  /** An extension writes it. */
  @Test
  fun onlyAWebAddressIsAHome() {
    fun home(address: String) = offered(listOf(ext("A", "1" to "en", home = address)), null).single().home
    assertEquals("https://example.org", home("https://example.org"))
    for (address in listOf("about:blank", "javascript:alert(1)", "file:///etc", "")) assertNull(home(address), address)
  }

  private fun read(count: Count, vararg numbers: Double) =
    toProbe(SOURCE, ProbeRead.Chapters(rows(*numbers).inSeason(count), count), 5)

  @Test
  fun aProbeKeepsWhatItWasCountedWith() {
    val second = read(Count(81, unsure = true), 83.0, 82.0, 81.0)
    assertEquals(listOf(2.0, 3, 81, true), second.run { listOf(latest, count, offset, unsure) })
    val finished = read(Count(0, end = 81), 84.0, 81.0, 80.0)
    assertEquals(listOf(81.0, 81, 84), finished.run { listOf(latest, end, beyond) })
    assertNull(read(Count(0, end = 81), 80.0).beyond)
  }

  @Test
  fun aNewCountRenumbersWhatTheKeptListGave() {
    val list = rows(121.0, 120.0)
    val probe = read(Count(), 121.0, 120.0)
    val next = probe.recounted(list, Count(81))
    assertEquals(listOf(40.0, 81, 5L), next.run { listOf(latest, offset, updatedAt) }, "with its time")
    assertEquals(probe, probe.recounted(list, Count()))
    val another = probe.copy(latest = 150.0, count = 40)
    assertEquals(another, another.recounted(list, Count(81)), "another device's list")
    // Counted at 81 by a build that didn't keep the offset.
    assertEquals(next, next.copy(offset = null).recounted(list, Count(81)))
  }

  @Test
  fun aNewEndRecountsOrStopsTheProbe() {
    val list = rows(84.0, 82.0, 80.0)
    val probe = read(Count(), 84.0, 82.0, 80.0)
    val ended = probe.recounted(list, Count(0, end = 81))
    assertEquals(listOf(80.0, 81), ended.run { listOf(latest, end) })
    assertEquals(82.0, ended.recounted(list, Count(0, end = 83)).latest)
    assertEquals(probe, ended.recounted(list, Count()), "running again")
    val far = probe(90.0, listOf(85, 70)).copy(count = 89, offset = 0)
    val stopped = far.recounted(null, Count(0, end = 81))
    assertEquals(listOf(81.0, 81, listOf(70), 81, 90), stopped.run { listOf(latest, count, gaps, end, beyond) })
    assertEquals(90, stopped.recounted(null, Count(0, end = 70)).beyond, "the furthest known stays")
    assertEquals(far, far.recounted(null, Count(0, end = 95)))
  }
}
