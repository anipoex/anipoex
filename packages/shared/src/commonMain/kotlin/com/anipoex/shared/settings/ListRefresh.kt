package com.anipoex.shared.settings

import com.anipoex.shared.Saved
import com.anipoex.shared.Settings
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Instant
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.intOrNull

// The Expo app's names and shapes: the first is synced, the last isn't.
private const val VIEW = "mangaList"
private const val REFRESH = "refresh"
private const val AT = "device.listRefreshedAt"

/** In minutes. */
val refreshMinutes = listOf(5, 15, 30, 60)

fun refreshLabel(minutes: Int) = if (minutes == 60) "1 hour" else "$minutes min"

data class RefreshOptions(val onOpen: Boolean = true, val minutes: Int = 15) {
  val label
    get() = refreshLabel(minutes)

  val onOpenNote
    get() = "Fetch your whole list when you open the app"

  val minutesNote
    get() = "Only when the last refresh is older than this"
}

/** When opening the app asks AniList for the whole list. */
class ListRefresh internal constructor(private val settings: Settings, private val saved: Saved) {
  private val mutableState = MutableStateFlow(read())
  val state: StateFlow<RefreshOptions> = mutableState

  init {
    settings.onPull { mutableState.value = read() }
  }

  fun setOnOpen(on: Boolean) = keep("onOpen", JsonPrimitive(on))

  fun setMinutes(minutes: Int) = keep("minutes", JsonPrimitive(minutes))

  internal fun done(at: Instant) = saved.write(AT, at.toEpochMilliseconds().toString())

  /** What the device has is known to be wrong, so it is due whatever the user chose. */
  internal fun outdated() = saved.write(AT, "")

  internal fun due(now: Instant): Boolean {
    val at = saved.read(AT)?.toLongOrNull()?.let(Instant::fromEpochMilliseconds) ?: return true
    if (!state.value.onOpen) return false
    // A clock set back makes it negative.
    return (now - at).absoluteValue > state.value.minutes.minutes
  }

  private fun stored() = settings.section(VIEW)[REFRESH] as? JsonObject ?: JsonObject(emptyMap())

  private fun keep(field: String, value: JsonElement) {
    settings.patch(VIEW, JsonObject(mapOf(REFRESH to JsonObject(stored() + (field to value)))))
    mutableState.value = read()
  }

  private fun read(): RefreshOptions {
    val default = RefreshOptions()
    val stored = stored()
    return RefreshOptions(
      (stored["onOpen"] as? JsonPrimitive)?.booleanOrNull ?: default.onOpen,
      (stored["minutes"] as? JsonPrimitive)?.intOrNull?.takeIf { it > 0 } ?: default.minutes,
    )
  }
}
