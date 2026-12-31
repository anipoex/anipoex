package com.anipoex.shared.settings

import com.anipoex.shared.Memory
import com.anipoex.shared.Settings
import com.anipoex.shared.section
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Instant
import kotlinx.coroutines.test.runTest

class ListRefreshTest {
  private val saved = Memory()
  private val settings = Settings(saved)
  private val refresh = ListRefresh(settings, saved)
  private val start = Instant.fromEpochSeconds(1_000_000)

  @Test
  fun onlyWhatWasChosenIsKept() {
    settings.patch("mangaList", section("""{"density":0}"""))
    assertEquals(RefreshOptions(onOpen = true, minutes = 15), refresh.state.value)
    refresh.setMinutes(60)
    assertEquals(section("""{"density":0,"refresh":{"minutes":60}}"""), settings.section("mangaList"))
    refresh.setOnOpen(false)
    assertEquals(
      section("""{"density":0,"refresh":{"minutes":60,"onOpen":false}}"""), settings.section("mangaList"),
    )
    assertEquals(RefreshOptions(onOpen = false, minutes = 60), ListRefresh(settings, saved).state.value)
  }

  @Test
  fun anotherDevicesCounts() = runTest {
    settings.table.write(emptyMap(), mapOf("mangaList" to section("""{"refresh":{"onOpen":true,"minutes":45}}""")))
    assertEquals("45 min", refresh.state.value.label)
  }

  @Test
  fun aLastTimeIsRememberedAcrossStarts() {
    assertTrue(refresh.due(start))
    refresh.done(start)
    val again = ListRefresh(settings, saved)
    assertFalse(again.due(start + 14.minutes))
    assertTrue(again.due(start + 16.minutes))
    // The clock was set back.
    assertTrue(again.due(start - 16.minutes))
  }

  @Test
  fun offItIsDueOnlyWhenWrong() {
    refresh.setOnOpen(false)
    refresh.done(start)
    assertFalse(refresh.due(start + 60.minutes))
    // Unless what the device has is known to be wrong.
    refresh.outdated()
    assertTrue(refresh.due(start))
  }

  @Test
  fun anHourIsNamed() = assertEquals(listOf("5 min", "15 min", "30 min", "1 hour"), refreshMinutes.map(::refreshLabel))
}
