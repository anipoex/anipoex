package com.anipoex.shared.reader

import com.anipoex.shared.Saved
import com.anipoex.shared.sources.isRead
import com.anipoex.shared.sync.SyncTable
import com.anipoex.shared.sync.changed
import kotlin.time.Clock
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.updateAndGet
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement

// The Expo app's name and shape.
private const val KEY = "reading-positions"

// An old record can have an empty offset.
private val lenient = Json { ignoreUnknownKeys = true; coerceInputValues = true }

/** How far down its last page a manga on no list counts as read. */
private const val END = 0.9

/** Where the user is in the chapter they are reading. */
@Serializable
internal data class Position(
  val sourceId: String,
  /** Its url in that source. */
  val chapterId: String,
  val number: Double,
  val scanlator: String? = null,
  /** The first page on screen, from 1. */
  val page: Int,
  val pages: Int,
  /** How far down that page, 0 to 1. */
  val offset: Double = 0.0,
  val readAt: Long = 0,
) {
  /** The very top says which chapter, but no page. */
  val pastTop
    get() = page > 1 || offset > 0

  /** A look at the top of another chapter doesn't take the page read, unless it comes later. */
  fun outranks(next: Position) = pastTop && !next.pastTop && (next.number < 0 || next.number <= number)

  /** Its chapter was read. [progress] is null off the list, where a one-page strip is always on its last page. */
  fun isOver(progress: Int?) =
    if (progress == null) page >= pages && offset >= END else isRead(progress, number)
}

/** One for each manga, until its chapter is read. By the manga's key: AniList's id, or the Expo app's own. */
internal class Positions(
  private val saved: Saved,
  private val clock: () -> Long = { Clock.System.now().toEpochMilliseconds() },
) : SyncTable<Position> {
  override val name = KEY
  override val changes = MutableStateFlow(stored())

  operator fun get(manga: Int) = changes.value["$manga"]

  fun keep(manga: Int, position: Position) {
    val before = this[manga]
    if (before != null && (before.outranks(position) || before.copy(readAt = 0) == position.copy(readAt = 0))) return
    restore(manga, position.copy(readAt = clock()))
  }

  fun restore(manga: Int, position: Position) = put { it + ("$manga" to position) }

  /** Only that of [chapter], when given. Returns what it dropped. */
  fun drop(manga: Int, chapter: String? = null): Position? {
    val before = this[manga]?.takeIf { chapter == null || it.chapterId == chapter } ?: return null
    put { it - "$manga" }
    return before
  }

  private fun put(change: (Map<String, Position>) -> Map<String, Position>) =
    saved.write(KEY, lenient.encodeToString(changes.updateAndGet(change)))

  private fun stored(): Map<String, Position> =
    try {
      val all = saved.read(KEY)?.let { lenient.decodeFromString<Map<String, JsonElement>>(it) }.orEmpty()
      all.mapNotNull { (key, value) -> decode(value)?.let { key to it } }.toMap()
    } catch (_: IllegalArgumentException) {
      emptyMap()
    }

  override suspend fun read() = changes.value

  override suspend fun write(seen: Map<String, Position>, changes: Map<String, Position?>): Set<String> {
    var taken = emptyMap<String, Position?>()
    put { now ->
      taken = changes.filterKeys { now[it] == seen[it] }
      now.changed(taken)
    }
    return taken.keys
  }

  override fun encode(value: Position) = lenient.encodeToJsonElement(value)

  override fun decode(json: JsonElement): Position? =
    try {
      lenient.decodeFromJsonElement<Position>(json)
    } catch (_: IllegalArgumentException) {
      null
    }
}
