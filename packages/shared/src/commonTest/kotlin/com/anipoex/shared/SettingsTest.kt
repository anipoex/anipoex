package com.anipoex.shared

import com.anipoex.shared.library.ListOptions
import com.anipoex.shared.library.SavedListOptions
import com.anipoex.shared.library.SortBy
import com.anipoex.shared.library.TitlePosition
import com.anipoex.shared.sync.canonical
import com.anipoex.shared.tracking.Notes
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject

internal fun section(json: String) = Json.parseToJsonElement(json) as JsonObject

class SettingsTest {
  private val notes = Notes()

  private fun assertStored(json: String, name: String) =
    assertEquals(canonical(section(json)), notes.read(name)?.let { canonical(section(it)) })

  @Test
  fun aSettingKeepsTheFieldsOnlyAnotherAppKnows() {
    notes.write("mangaList", """{"density":0,"title":"below","refresh":{"onOpen":false,"minutes":30}}""")
    val options = SavedListOptions(notes)
    options.set(options.state.value.copy(density = -1))
    assertStored("""{"density":-1,"title":"below","refresh":{"onOpen":false,"minutes":30}}""", "mangaList")
  }

  /** It would say the defaults are this device's choice, over another's. */
  @Test
  fun aFilterDoesNotWriteTheView() {
    val options = SavedListOptions(notes)
    options.set(ListOptions(sort = SortBy.Score))
    assertNull(notes.read("mangaList"))
  }

  @Test
  fun aSectionPulledShowsAtOnce() = runTest {
    val settings = Settings(notes)
    val options = SavedListOptions(notes, settings)
    options.set(ListOptions(sort = SortBy.Score))
    settings.table.write(emptyMap(), mapOf("mangaList" to section("""{"density":-1,"title":"over"}""")))
    assertEquals(ListOptions(sort = SortBy.Score, density = -1, title = TitlePosition.Over), options.state.value)
    assertStored("""{"density":-1,"title":"over"}""", "mangaList")
  }

  /** The Expo app's own are never lost by a device that only has this one. */
  @Test
  fun sectionsWithNoPageHereYetAreKept() = runTest {
    val theme = section("""{"family":"ink","preference":"dark"}""")
    Settings(notes).table.write(emptyMap(), mapOf("theme" to theme, "device" to section("""{"id":"x"}""")))
    assertEquals(mapOf("theme" to theme), Settings(notes).table.read())
    assertNull(notes.read("device"))
  }
}
