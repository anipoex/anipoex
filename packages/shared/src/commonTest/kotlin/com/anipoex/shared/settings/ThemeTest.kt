package com.anipoex.shared.settings

import com.anipoex.shared.Memory
import com.anipoex.shared.Settings
import com.anipoex.shared.section
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.coroutines.test.runTest

class ThemeTest {
  private val saved = Memory()
  private val settings = Settings(saved)
  private val theme = SavedTheme(settings)

  @Test
  fun aChoiceIsKeptAsTheExpoAppDoes() {
    assertEquals(Theme(ThemeMode.System, Palette.Default), theme.state.value)
    theme.set(Palette.Ink)
    theme.set(ThemeMode.Dark)
    assertEquals(section("""{"family":"ink","preference":"dark"}"""), settings.section("theme"))
    assertEquals(Theme(ThemeMode.Dark, Palette.Ink), SavedTheme(Settings(saved)).state.value)
  }

  @Test
  fun anotherDevicesShowsAtOnce() = runTest {
    settings.table.write(emptyMap(), mapOf("theme" to section("""{"family":"moon","preference":"light"}""")))
    assertEquals(Theme(ThemeMode.Light, Palette.Moon), theme.state.value)
  }

  @Test
  fun oneThisVersionDoesNotKnowIsTheDefault() {
    settings.patch("theme", section("""{"family":"sea","preference":7}"""))
    assertEquals(Theme(ThemeMode.System, Palette.Default), SavedTheme(settings).state.value)
  }
}
