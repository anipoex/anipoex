package com.anipoex.shared.sources

import com.anipoex.shared.detail.TitleRow
import com.anipoex.shared.extensions.SourceManga
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.serialization.json.Json

class SourceMatchTest {
  private fun read(text: String) = readMatch(Json.parseToJsonElement(text))

  private fun picked(titles: List<String>, vararg results: String) =
    pickMatch(results.map { SourceManga("/$it", it) }, titles)?.title

  private fun titles(vararg rows: Pair<String, String>) = searchTitles(rows.map { TitleRow(it.first, it.second) })

  /** The shapes the Expo app keeps, and syncs. */
  @Test
  fun everyStoredShapeIsReadAndWrittenAsItCame() {
    for (text in
      listOf(
        """{"sourceId":"1"}""",
        """{"sourceId":"1","manga":null}""",
        """{"sourceId":"1","manga":{"url":"/a","title":"A","memo":"{}"},"auto":true}""",
      )) assertEquals(text, read(text)!!.toJson().toString())
    assertTrue(read("""{"sourceId":"1"}""")!!.pending)
    assertFalse(read("""{"sourceId":"1","manga":null}""")!!.pending)
  }

  @Test
  fun whatIsNotAMatchIsNoChoice() {
    for (text in
      listOf(
        "\"example\"",
        "7",
        "{}",
        """{"deselected":true}""",
        """{"sourceId":1}""",
        """{"sourceId":"1","manga":"x"}""",
        """{"sourceId":"1","manga":{}}""",
        """{"sourceId":"1","manga":{"url":1,"title":"A"}}""",
      )) assertNull(read(text), text)
    assertNull(readMatch(null))
  }

  @Test
  fun anEqualTitleMatchesWhateverItsCaseAndMarks() {
    assertEquals("ONE PIECE!", picked(listOf("One Piece"), "Other", "ONE PIECE!"))
    assertEquals("Pokemon Adventures", picked(listOf("Pokémon: Adventures"), "Pokemon Adventures"))
    assertEquals("Omniscient Readers Viewpoint", picked(listOf("Omniscient Reader’s Viewpoint"), "Omniscient Readers Viewpoint"))
    assertEquals(
      "Kaguya-sama wa Kokurasetai: Tensai-tachi no Ren'ai Zunōsen",
      picked(
        listOf("Kaguya-sama wa Kokurasetai: Tensai-tachi no Renai Zunousen"),
        "Kaguya-sama wa Kokurasetai: Doujin-ban",
        "Kaguya-sama wa Kokurasetai: Tensai-tachi no Ren'ai Zunōsen",
      ),
    )
  }

  @Test
  fun aSimilarTitleNeverMatches() {
    val titles = listOf("The Beginning After the End", "Solo Leveling", "Monster", "One Piece", "ハハ")
    assertNull(
      picked(
        titles,
        "The Beginning After The End (Novel)",
        "The Beginning After The End *NOVELA",
        "Solo Leveling: Ragnarok",
        "Solo Leveling 2",
        "Monsters",
        "One Piece Party",
        "パパ",
        "!!!",
      )
    )
  }

  @Test
  fun anEditionTagIsDroppedOnlyWhenNothingIsEqual() {
    assertEquals("One Piece", picked(listOf("One Piece"), "One Piece (Official)", "One Piece"))
    for (title in listOf("Overgeared [Official]", "Overgeared (Official Colored)", "Overgeared (Remake)"))
      assertEquals(title, picked(listOf("Overgeared"), title))
    assertNull(picked(listOf("One Punch-Man"), "One-punch Man (ONE)"), "the webcomic")
    assertNull(picked(listOf("One Punch Man"), "odio amarte (one punch man)"), "a fan comic")
  }

  @Test
  fun itSearchesRomajiThenEnglishThenLatinSynonyms() {
    val found =
      titles(
        "English" to "Demon Slayer: Kimetsu no Yaiba",
        "Romaji" to "Kimetsu no Yaiba",
        "Native" to "鬼滅の刃",
        "Also known as" to "KIMETSU NO YAIBA",
        "Also known as" to "鬼灭之刃",
        "Also known as" to "Клинок, рассекающий демонов",
        "Also known as" to "Guardianes de la Noche",
        "Also known as" to "Demon Slayer",
        "Also known as" to "Lâmina",
        "Also known as" to "One too many",
      )
    val wanted =
      listOf("Kimetsu no Yaiba", "Demon Slayer: Kimetsu no Yaiba", "Guardianes de la Noche", "Demon Slayer", "Lâmina")
    assertEquals(wanted, found.search)
    assertTrue("鬼滅の刃" in found.all)
  }

  @Test
  fun aTitleWithNoLanguageIsSearchedToo() {
    val found = titles("Title" to "Shown: The Long Road", "Also known as" to "Alias")
    assertEquals(listOf("Shown: The Long Road", "The Long Road", "Alias"), found.search)
  }

  @Test
  fun aSubtitleOfOneWordNamesAnotherWork() {
    val found = titles("Romaji" to "Na Honjaman Level Up: Ragnarok", "Also known as" to "Solo Leveling: Ragnarok")
    assertFalse("Ragnarok" in found.search)
    assertNull(picked(found.all, "Ragnarok"))
    val dark = titles("Romaji" to "Muk-Hyang Dark Lady", "Also known as" to "Mookhyang: Dark Lady")
    assertEquals("Dark Lady", picked(dark.all, "Dark Lady"))
  }
}
