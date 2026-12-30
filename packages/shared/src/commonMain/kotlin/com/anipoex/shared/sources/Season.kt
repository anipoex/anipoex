package com.anipoex.shared.sources

import com.anipoex.shared.extensions.SourceManga
import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.ln
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.KeepGeneratedSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonTransformingSerializer

/** A manga a page may count before this one. The dates are in ms. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
internal data class Prequel(
  val id: Int,
  val titles: List<String>,
  val chapters: Int,
  @EncodeDefault(EncodeDefault.Mode.NEVER) val start: Long? = null,
  @EncodeDefault(EncodeDefault.Mode.NEVER) val end: Long? = null,
)

/** What AniList says of a manga's numbers; the Expo app's shape, which it syncs. */
@OptIn(ExperimentalSerializationApi::class)
@KeepGeneratedSerializer
@Serializable(with = SeasonShape::class)
internal data class Season(
  @EncodeDefault(EncodeDefault.Mode.NEVER) val start: Long? = null,
  /** Its total, once finished. */
  @EncodeDefault(EncodeDefault.Mode.NEVER) val chapters: Int? = null,
  @EncodeDefault(EncodeDefault.Mode.NEVER) val sequel: Boolean? = null,
  /** The nearest first. */
  val prequels: List<Prequel> = emptyList(),
) {
  /** Past it, a page's chapters are the sequel's; with none, they are extras or a wrong total. */
  val end
    get() = chapters.takeIf { sequel == true }

  val prequelTitles
    get() = prequels.flatMap { it.titles }
}

/** The first build kept only the prequels. */
@OptIn(ExperimentalSerializationApi::class)
private object SeasonShape : JsonTransformingSerializer<Season>(Season.generatedSerializer()) {
  override fun transformDeserialize(element: JsonElement) =
    if (element is JsonArray) JsonObject(mapOf("prequels" to element)) else element
}

/** Why the automatic offset is what it is. */
internal enum class OffsetReason { None, After, Title, Continues, Prequel, Restarts, Unsure }

/** [prequel] is the one whose total the offset is. */
internal data class AutoOffset(val offset: Int, val reason: OffsetReason, val prequel: String? = null)

/** How a page's numbers become this manga's. */
internal data class Count(
  /** The prequels' chapters it counts first. */
  val offset: Int = 0,
  /** The last of this manga. */
  val end: Int? = null,
  /** Nothing told how the page counts. */
  val unsure: Boolean = false,
)

/** How much nearer than 0 an offset must leave the page: a finished total is exact, a guess isn't. */
private val EXACT = ln(1.1)
private val GUESSED = ln(1.5)

/** A guess that even an offset of 0 misses by more says nothing. */
private val FAR = ln(3.0)

/** How near a prequel's total a page must end to be only that prequel's. */
private const val NEAR = 0.05

/** At the nearest prequel's own pace, so the pause between seasons doesn't count. */
private fun Season.expected(now: Long): Double? {
  chapters?.takeIf { it > 0 }?.let { return it.toDouble() }
  val (_, _, before, from, until) = prequels.first()
  if (start == null || from == null || until == null || until <= from) return null
  return ((now - start).toDouble() * before / (until - from)).coerceAtLeast(1.0)
}

private fun wholes(numbers: List<Double>) = numbers.map { floor(it).toInt() }.filter { it >= 1 }

/**
 * What to take off a page's [numbers], as its source gives them. The rules, in
 * order, are in `okf/stores/season-offsets.md`.
 */
internal fun autoOffset(season: Season?, title: String, numbers: List<Double>, now: Long): AutoOffset {
  if (season == null || season.prequels.isEmpty()) return AutoOffset(0, OffsetReason.None)
  val wholes = wholes(numbers).ifEmpty { return AutoOffset(0, OffsetReason.Restarts) }
  val last = wholes.max()
  val prequels = season.prequels
  val totals = prequels.runningFold(0) { sum, it -> sum + it.chapters }.drop(1)
  fun at(index: Int, reason: OffsetReason) = AutoOffset(totals[index], reason, prequels[index].titles.firstOrNull())
  fun named(index: Int) = pickMatch(listOf(SourceManga("", title)), prequels[index].titles) != null
  val reached = totals.indexOfFirst { it >= last }
  val endsThere = reached >= 0 && last >= totals[reached] * (1 - NEAR)
  val expected = season.expected(now)
  if (expected != null) {
    val exact = season.chapters.let { it != null && it > 0 }
    fun miss(offset: Int) = abs(ln((last - offset) / expected))
    val misses =
      totals.mapIndexed { index, total ->
        when {
          total < last -> miss(total)
          index == reached && endsThere -> ln(total.toDouble() / last)
          // Past the page's end it leaves nothing of this season.
          else -> Double.POSITIVE_INFINITY
        }
      }
    val best = misses.indices.minBy { misses[it] }
    val none = miss(0)
    if (misses[best] + (if (exact) EXACT else GUESSED) < none)
      return at(best, if (best == reached) OffsetReason.Prequel else OffsetReason.Continues)
    // The count fits both; an exact one still keeps a page that ends nearer its own total.
    if (endsThere && named(reached) && (!exact || ln(totals[reached].toDouble() / last) < none))
      return at(reached, OffsetReason.Prequel)
    if (exact || none <= FAR) return AutoOffset(0, OffsetReason.Restarts)
  }
  val past = totals.indexOfLast { it < wholes.min() }
  if (past >= 0) return at(past, OffsetReason.After)
  // A page short of the guess may be a source behind, not the prequel.
  val titled = if (expected == null || last > expected) prequels.indices.indexOfFirst(::named) else -1
  return if (titled >= 0) at(titled, OffsetReason.Title) else AutoOffset(0, OffsetReason.Unsure)
}

/** [own] is the offset the user set for the source, which always wins. */
internal fun countOf(season: Season?, own: Int?, title: String, numbers: List<Double>, now: Long): Count {
  if (own != null) return Count(own, season?.end)
  val auto = autoOffset(season, title, numbers, now)
  return Count(auto.offset, season?.end, unsure = auto.reason == OffsetReason.Unsure)
}

/** Whether [offset] leaves a page nothing of this season. */
internal fun onlyEarlier(offset: Int, numbers: List<Double>) = wholes(numbers).maxOrNull()?.let { offset >= it } == true

/** The same of a page already counted: a chapter of this season is 1 or more. */
internal val Probe.onlyEarlier
  get() = matched && (offset ?: 0) > 0 && latest < 1 && beyond == null

/** One counted with another offset than the user's, or before probes kept it, waits for a read. */
internal fun Probe.isCounted(season: Season?, own: Int?) =
  !matched || season?.prequels.isNullOrEmpty() || offset != null && (own ?: offset) == offset

/** Those that count; one [Probe.unsure] doesn't beside one AniList placed. */
internal fun counted(probes: Map<String, Probe>, season: Season?, own: Map<String, Int>): Map<String, Probe> {
  val counted = probes.filter { (source, probe) -> probe.isCounted(season, own[source]) }
  val placed = counted.values.any { it.matched && it.unsure != true }
  return if (placed) counted.filterValues { it.unsure != true } else counted
}
