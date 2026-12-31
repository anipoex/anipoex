package com.anipoex.shared.settings

import com.anipoex.shared.Settings
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put

// The Expo app's section and shape, which it syncs.
private const val THEME = "theme"
private const val FAMILY = "family"
private const val PREFERENCE = "preference"

enum class ThemeMode { System, Light, Dark }

/** `Default` is the app icon's violet, and `Ink` black and white. */
enum class Palette { Default, Ink, Moon, Grass }

data class Theme(val mode: ThemeMode = ThemeMode.System, val palette: Palette = Palette.Default) {
  internal val label
    get() = "${mode.name} · ${palette.name}"
}

class SavedTheme internal constructor(private val settings: Settings) {
  private val mutableState = MutableStateFlow(read())
  val state: StateFlow<Theme> = mutableState

  init {
    settings.onPull { mutableState.value = read() }
  }

  fun set(mode: ThemeMode) = keep(PREFERENCE, mode)

  fun set(palette: Palette) = keep(FAMILY, palette)

  private fun keep(field: String, choice: Enum<*>) {
    settings.patch(THEME, buildJsonObject { put(field, choice.name.lowercase()) })
    mutableState.value = read()
  }

  /** What this version doesn't know is the default. */
  private fun read(): Theme {
    val section = settings.section(THEME)
    fun text(field: String) = (section[field] as? JsonPrimitive)?.contentOrNull
    return Theme(
      ThemeMode.entries.find { it.name.lowercase() == text(PREFERENCE) } ?: ThemeMode.System,
      Palette.entries.find { it.name.lowercase() == text(FAMILY) } ?: Palette.Default,
    )
  }
}
