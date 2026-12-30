package com.anipoex.shared.sources

import com.anipoex.shared.Settings
import com.anipoex.shared.extensions.InstalledExtension
import com.anipoex.shared.extensions.Language
import com.anipoex.shared.extensions.deviceLanguage
import com.anipoex.shared.extensions.languageOf
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.jsonObject

// The Expo app's section and shape, which it syncs.
private const val SOURCES = "sources"
private const val SLOW_SKIP = 60

val slowSkips = listOf(0, 30, SLOW_SKIP, 120)

fun slowSkipLabel(seconds: Int) = if (seconds == 0) "Off" else if (seconds < 60) "$seconds s" else "${seconds / 60} min"

data class SourceOptions(
  /** After a scan, the best source is chosen by itself. */
  val autoPick: Boolean = true,
  /** Those of the installed extensions, the preferred first: a tie goes by it. */
  val languages: List<Language> = emptyList(),
  /** The seconds after which a scan of many manga gives up on a source; 0 never does. */
  val slowSkip: Int = SLOW_SKIP,
) {
  val slowSkipNote
    get() = "A source slower than this is left out of a Reading scan"

  val autoPickNote
    get() = "After a scan, the one with the most new chapters"

  val languagesNote
    get() =
      if (languages.isEmpty()) "Install an extension in one language to order them here."
      else
        "Sources tied on new chapters go to the language higher up. " +
          "Multi-language extensions only offer these languages."
}

@OptIn(ExperimentalSerializationApi::class)
@Serializable
private data class Stored(
  @EncodeDefault val autoPick: Boolean = true,
  @EncodeDefault val languages: List<String> = emptyList(),
  @EncodeDefault val slowSkip: Int = SLOW_SKIP,
)

class SourceSettings
internal constructor(
  private val settings: Settings,
  installed: StateFlow<List<InstalledExtension>>,
  scope: CoroutineScope,
  private val device: String = deviceLanguage(),
) {
  private val stored = MutableStateFlow(read())
  val state: StateFlow<SourceOptions> =
    combine(stored, installed, ::shown).stateIn(scope, SharingStarted.Eagerly, shown(stored.value, installed.value))

  init {
    settings.onPull { stored.value = read() }
  }

  fun setAutoPick(on: Boolean) = keep { it.copy(autoPick = on) }

  fun setSlowSkip(seconds: Int) = keep { it.copy(slowSkip = seconds) }

  fun move(language: String, to: Int) {
    val codes = state.value.languages.map { it.code } - language
    keep { it.copy(languages = codes.toMutableList().apply { add(to.coerceIn(0, size), language) }) }
  }

  /** The user's order, then the rest with the device's first. */
  private fun shown(stored: Stored, installed: List<InstalledExtension>): SourceOptions {
    val languages = singleLanguages(installed)
    val rest = (languages - stored.languages.toSet()).sortedBy { it != device }
    return SourceOptions(stored.autoPick, (stored.languages.filter { it in languages } + rest).map { languageOf(listOf(it)) }, stored.slowSkip)
  }

  private fun keep(change: (Stored) -> Stored) {
    stored.update(change)
    settings.patch(SOURCES, json.encodeToJsonElement(stored.value).jsonObject)
  }

  private fun read(): Stored =
    try {
      json.decodeFromJsonElement(settings.section(SOURCES))
    } catch (_: IllegalArgumentException) {
      Stored()
    }
}

private val json = Json { ignoreUnknownKeys = true }
