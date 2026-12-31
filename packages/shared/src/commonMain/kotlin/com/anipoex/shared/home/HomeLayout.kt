package com.anipoex.shared.home

import com.anipoex.shared.Saved
import com.anipoex.shared.Settings
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.put

private const val ACCOUNT = "AniList account"

/** In the order a section no layout has takes; [source] is whose data it shows. */
enum class SectionId(internal val key: String, val title: String, val source: String? = null) {
  Continue("continue", "Continue reading", ACCOUNT),
  Seasons("seasons", "New seasons", "From your scans"),
  Reading("reading", "Your reading", ACCOUNT),
  Trending("trending", "Trending now"),
  Because("because", "Read next", ACCOUNT),
  Genres("genres", "Browse by genre"),
  Following("following", "Following", ACCOUNT),
  Releasing("releasing", "Popular releasing"),
  New("new", "New this year"),
  Top("top", "Top rated"),
  Manhwa("manhwa", "Manhwa"),
  Planning("planning", "From your Planning", ACCOUNT),
  Global("global", "Reading now on AniList"),
}

enum class Preset(val label: String, val note: String, internal vararg val sections: SectionId) {
  Balanced(
    "Balanced",
    "Your reading first, then the catalog.",
    SectionId.Continue,
    SectionId.Seasons,
    SectionId.Reading,
    SectionId.Trending,
    SectionId.Because,
    SectionId.Genres,
    SectionId.Following,
    SectionId.Releasing,
    SectionId.New,
  ),
  Discover(
    "Discover",
    "Only the catalog: trends, genres and new releases.",
    SectionId.Trending,
    SectionId.Releasing,
    SectionId.Genres,
    SectionId.New,
    SectionId.Top,
    SectionId.Manhwa,
    SectionId.Global,
  ),
  Personal(
    "Personal",
    "Your list first; Trending goes last.",
    SectionId.Continue,
    SectionId.Seasons,
    SectionId.Reading,
    SectionId.Because,
    SectionId.Planning,
    SectionId.Following,
    SectionId.Trending,
  );

  internal val layout
    get() = HomeLayout(sections.toList() + SectionId.entries.filter { it !in sections }, sections.toSet())
}

/** [order] has every section once; [on], those Home shows. */
data class HomeLayout(val order: List<SectionId>, val on: Set<SectionId>) {
  val visible: List<SectionId> = order.filter { it in on }

  /** The one whose sections Home shows, in its order; null for the user's own. */
  val preset: Preset? = Preset.entries.find { it.sections.toList() == visible }

  val note: String
    get() = preset?.note ?: "You changed the sections or their order."
}

private const val HOME = "home"
private const val CUSTOM = "custom"

/** What Home shows and in which order, on every device of the user. */
class SavedHomeLayout internal constructor(private val settings: Settings) {
  constructor(saved: Saved) : this(Settings(saved))

  private val mutableState = MutableStateFlow(read())
  val state: StateFlow<HomeLayout> = mutableState

  init {
    settings.onPull { mutableState.value = read() }
  }

  fun choose(preset: Preset) = set(preset.layout)

  fun toggle(section: SectionId) = state.value.run { set(copy(on = if (section in on) on - section else on + section)) }

  /** [to] is a place in the whole order, counted without the one that moves. */
  fun move(section: SectionId, to: Int) =
    state.value.run {
      val rest = order - section
      set(copy(order = rest.toMutableList().apply { add(to.coerceIn(0, rest.size), section) }))
    }

  private fun set(layout: HomeLayout) {
    mutableState.value = layout
    settings.patch(
      HOME,
      buildJsonObject {
        put("preset", layout.preset?.name?.lowercase() ?: CUSTOM)
        put("order", JsonArray(layout.order.map { JsonPrimitive(it.key) }))
        put("on", JsonArray(layout.on.map { JsonPrimitive(it.key) }))
      },
    )
  }

  /** What another build wrote: sections this one lacks go, those it adds come hidden at the end. */
  private fun read(): HomeLayout {
    val stored = settings.section(HOME)
    val order = stored.sections("order")
    val on = stored.sections("on")
    val preset = (stored["preset"] as? JsonPrimitive)?.contentOrNull
    val known = preset == CUSTOM || Preset.entries.any { it.name.lowercase() == preset }
    if (order == null || on == null || !known) return Preset.Balanced.layout
    return HomeLayout((order + SectionId.entries).distinct(), on.toSet())
  }
}

private fun JsonObject.sections(field: String): List<SectionId>? =
  (this[field] as? JsonArray)?.mapNotNull { name ->
    SectionId.entries.find { it.key == (name as? JsonPrimitive)?.contentOrNull }
  }
