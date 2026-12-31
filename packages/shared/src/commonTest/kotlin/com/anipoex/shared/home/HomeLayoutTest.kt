package com.anipoex.shared.home

import com.anipoex.shared.Memory
import com.anipoex.shared.Settings
import com.anipoex.shared.home.SectionId.Because
import com.anipoex.shared.home.SectionId.Continue
import com.anipoex.shared.home.SectionId.Following
import com.anipoex.shared.home.SectionId.Genres
import com.anipoex.shared.home.SectionId.Global
import com.anipoex.shared.home.SectionId.Manhwa
import com.anipoex.shared.home.SectionId.New
import com.anipoex.shared.home.SectionId.Planning
import com.anipoex.shared.home.SectionId.Reading
import com.anipoex.shared.home.SectionId.Releasing
import com.anipoex.shared.home.SectionId.Seasons
import com.anipoex.shared.home.SectionId.Top
import com.anipoex.shared.home.SectionId.Trending
import com.anipoex.shared.section
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlinx.coroutines.test.runTest

class HomeLayoutTest {
  private val saved = Memory()
  private val settings = Settings(saved)
  private val layouts = SavedHomeLayout(settings)
  private val layout
    get() = layouts.state.value

  private fun reads(json: String): HomeLayout {
    saved.write("home", json)
    return SavedHomeLayout(settings).state.value
  }

  private val balanced =
    listOf(Continue, Seasons, Reading, Trending, Because, Genres, Following, Releasing, New)

  @Test
  fun homeStartsBalanced() {
    assertEquals(Preset.Balanced, layout.preset)
    assertEquals(balanced, layout.visible)
    assertEquals(balanced + listOf(Top, Manhwa, Planning, Global), layout.order)
  }

  @Test
  fun aPresetPutsItsSectionsFirst() {
    layouts.choose(Preset.Discover)
    assertEquals(listOf(Trending, Releasing, Genres, New, Top, Manhwa, Global), layout.visible)
    assertEquals(
      layout.visible + listOf(Continue, Seasons, Reading, Because, Following, Planning),
      layout.order,
    )
    assertEquals(layout, SavedHomeLayout(settings).state.value)
  }

  @Test
  fun aToggleMakesItCustomAndTurningItBackIsThePresetAgain() {
    layouts.toggle(Genres)
    assertNull(layout.preset)
    assertEquals(balanced - Genres, layout.visible)
    layouts.toggle(Genres)
    assertEquals(Preset.Balanced, layout.preset)
    assertEquals(balanced, layout.visible)
  }

  @Test
  fun aSectionMovesToThePlaceItIsGiven() {
    layouts.move(New, to = 0)
    assertEquals(listOf(New, Continue, Seasons), layout.order.take(3))
    assertNull(layout.preset)
    layouts.move(New, to = 8)
    assertEquals(Preset.Balanced, layout.preset)
    layouts.move(Continue, to = 99)
    assertEquals(Continue, layout.order.last())
  }

  /** What isn't shown can move without changing Home. */
  @Test
  fun aHiddenSectionMovesWithinThePreset() {
    layouts.move(Global, to = 0)
    assertEquals(Preset.Balanced, layout.preset)
    assertEquals(Global, layout.order.first())
  }

  @Test
  fun unknownSectionsGoAndMissingOnesComeHidden() {
    val read = reads("""{"preset":"custom","order":["top","later","top","genres"],"on":["genres","later","top"]}""")
    assertEquals(listOf(Top, Genres), read.visible)
    assertEquals(SectionId.entries.toSet(), read.order.toSet())
    assertEquals(SectionId.entries.size, read.order.size)
    assertNull(read.preset)
  }

  /** A preset that grew since is no longer what Home shows. */
  @Test
  fun aPresetNameThatNoLongerMatchesIsCustom() =
    assertNull(reads("""{"preset":"balanced","order":["continue","trending"],"on":["continue","trending"]}""").preset)

  @Test
  fun garbageReadsAsBalanced() {
    val odd = listOf("""{"preset":"other","order":[],"on":[]}""", """{"preset":"custom","order":1}""")
    for (json in listOf("", "[]", "{") + odd)
      assertEquals(balanced, reads(json).visible, json)
  }

  @Test
  fun nothingOnIsKept() = assertEquals(emptyList(), reads("""{"preset":"custom","order":[],"on":[]}""").visible)

  @Test
  fun aPulledLayoutShowsAtOnce() = runTest {
    val other = Settings(Memory()).also { SavedHomeLayout(it).choose(Preset.Personal) }
    settings.table.write(emptyMap(), other.table.read())
    assertEquals(Preset.Personal, layout.preset)
  }

  @Test
  fun itIsStoredAsTheExpoAppDoes() {
    layouts.choose(Preset.Discover)
    val stored = settings.section("home")
    assertEquals(section("""{"a":"discover"}""")["a"], stored["preset"])
    assertEquals(
      section("""{"on":["trending","releasing","genres","new","top","manhwa","global"]}""")["on"],
      stored["on"],
    )
    layouts.toggle(Top)
    assertEquals(section("""{"a":"custom"}""")["a"], settings.section("home")["preset"])
  }
}
