package com.anipoex.shared.library

import com.anipoex.shared.Saved
import com.anipoex.shared.Settings
import com.anipoex.shared.parsed
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

enum class Tri(val label: String) {
  Any("Any"),
  Include("Only"),
  Exclude("Excluded");

  val next
    get() = entries[(ordinal + 1) % entries.size]
}

enum class SortBy(val label: String) {
  Title("Alphabetical"),
  Unread("Unread"),
  Chapters("Total chapters"),
  Updated("Last updated"),
  Added("Date added"),
  Score("Score");

  internal val startsAscending
    get() = this == Title
}

/** `Split` is `Below` with the progress over the cover's foot. */
enum class TitlePosition { Below, Split, Over }

private const val NARROWEST = 3
private const val CELL = 150

data class ListOptions(
  val unread: Tri = Tri.Any,
  val started: Tri = Tri.Any,
  val completed: Tri = Tri.Any,
  val sort: SortBy = SortBy.Title,
  val ascending: Boolean = true,
  /** One column fewer or more than the width asks for: -1, 0 or 1. */
  val density: Int = 1,
  val title: TitlePosition = TitlePosition.Split,
  /** A library narrowed by the detail beside it shows rows, not covers. */
  val narrowAsRows: Boolean = true,
  val downloaded: Tri = Tri.Any,
) {
  val filtered = listOf(unread, started, downloaded, completed).any { it != Tri.Any }

  fun unfiltered(): ListOptions =
    copy(unread = Tri.Any, started = Tri.Any, downloaded = Tri.Any, completed = Tri.Any)

  /** The order in use turns around; a new one starts in its natural direction. */
  fun sortedBy(by: SortBy): ListOptions =
    copy(sort = by, ascending = if (by == sort) !ascending else by.startsAscending)

  /** For a pane [width] dp or points wide. */
  fun columns(width: Int, density: Int = this.density): Int = maxOf(NARROWEST, width / CELL) + density
}

// The Expo app's names and shapes: the first is synced, the second isn't.
private const val VIEW = "mangaList"
private const val DEVICE = "device.mangaList"

/** The list's options, the same after a restart. */
class SavedListOptions internal constructor(private val saved: Saved, private val settings: Settings) {
  constructor(saved: Saved) : this(saved, Settings(saved))

  private val mutableState = MutableStateFlow(read())
  val state: StateFlow<ListOptions> = mutableState

  init {
    settings.onPull { mutableState.value = read() }
  }

  fun set(options: ListOptions) {
    val before = state.value
    mutableState.value = options
    // Only what was chosen: a default written here would beat another device's choice.
    val view = buildJsonObject {
      if (options.density != before.density) put("density", options.density)
      if (options.title != before.title) put("title", options.title.stored)
    }
    val device = buildJsonObject {
      putJsonObject("filters") {
        put("unread", options.unread.stored)
        put("started", options.started.stored)
        put("downloaded", options.downloaded.stored)
        put("completed", options.completed.stored)
      }
      putJsonObject("sort") {
        put("by", options.sort.stored)
        put("ascending", options.ascending)
      }
      put("narrowAsRows", options.narrowAsRows)
    }
    settings.patch(VIEW, view)
    saved.write(DEVICE, device.toString())
  }

  /** What another build wrote and this one can't read takes its default. */
  private fun read(): ListOptions {
    val view = settings.section(VIEW)
    val device = saved.read(DEVICE).parsed()
    val filters = device["filters"] as? JsonObject
    val order = device["sort"] as? JsonObject
    val sort = order.choice("by") ?: SortBy.Title
    return ListOptions(
      unread = filters.choice("unread") ?: Tri.Any,
      started = filters.choice("started") ?: Tri.Any,
      completed = filters.choice("completed") ?: Tri.Any,
      sort = sort,
      ascending = order.value("ascending")?.booleanOrNull ?: sort.startsAscending,
      density = view.value("density")?.intOrNull?.takeIf { it in -1..1 } ?: 1,
      title = view.choice("title") ?: TitlePosition.Split,
      narrowAsRows = device.value("narrowAsRows")?.booleanOrNull ?: true,
      downloaded = filters.choice("downloaded") ?: Tri.Any,
    )
  }
}

private val Enum<*>.stored
  get() = name.lowercase()

private fun JsonObject?.value(key: String) = this?.get(key) as? JsonPrimitive

private inline fun <reified T : Enum<T>> JsonObject?.choice(key: String): T? =
  value(key)?.contentOrNull?.let { stored -> enumValues<T>().find { it.stored == stored } }
