package com.anipoex.shared.sources

import com.anipoex.shared.Ago
import com.anipoex.shared.extensions.baseLanguage
import com.anipoex.shared.timeAgo
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.time.Instant
import kotlinx.serialization.EncodeDefault
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.Serializable

private const val MAX_GAPS = 20
internal const val FAR_BEHIND = 10
private const val MAX_SWITCHES = 5

/** What the last read of a source found for a manga; the Expo app's shape, which it syncs. */
@OptIn(ExperimentalSerializationApi::class)
@Serializable
internal data class Probe(
  val provider: String,
  val providerName: String,
  /** The highest number. */
  val latest: Double,
  val count: Int,
  val matched: Boolean,
  val errored: Boolean,
  /** The whole numbers up to [latest] no chapter covers, newest first. */
  @EncodeDefault(EncodeDefault.Mode.NEVER) val gaps: List<Int>? = null,
  /** The prequel's chapters taken off its numbers. */
  @EncodeDefault(EncodeDefault.Mode.NEVER) val offset: Int? = null,
  /** Where the manga ended when it was counted. */
  @EncodeDefault(EncodeDefault.Mode.NEVER) val end: Int? = null,
  /** The last chapter past [end], the sequel's. */
  @EncodeDefault(EncodeDefault.Mode.NEVER) val beyond: Int? = null,
  /** See [Count.unsure]. */
  @EncodeDefault(EncodeDefault.Mode.NEVER) val unsure: Boolean? = null,
  @EncodeDefault(EncodeDefault.Mode.NEVER) val error: String? = null,
  val updatedAt: Long,
)

internal sealed interface ProbeRead {
  /** The [rows] are already in [count]. */
  class Chapters(val rows: List<ChapterRow>, val count: Count = Count()) : ProbeRead

  data object NoMatch : ProbeRead

  class Failed(val message: String) : ProbeRead
}

internal fun toProbe(source: SourceItem, read: ProbeRead, now: Long) = toProbe(source.id, source.name, read, now)

private fun toProbe(source: String, name: String, read: ProbeRead, now: Long): Probe {
  val rows = (read as? ProbeRead.Chapters)?.rows.orEmpty()
  val numbers = rows.map { it.number }
  val count = (read as? ProbeRead.Chapters)?.count?.takeIf { rows.isNotEmpty() }
  return Probe(
    provider = source,
    providerName = name,
    latest = latestOf(numbers),
    count = numbers.size,
    matched = numbers.isNotEmpty(),
    errored = read is ProbeRead.Failed,
    gaps = chapterGaps(numbers).ifEmpty { null },
    offset = count?.offset,
    end = count?.end,
    beyond = rows.mapNotNull { it.beyond }.maxOrNull()?.let { floor(it).toInt() },
    unsure = true.takeIf { count?.unsure == true },
    error = (read as? ProbeRead.Failed)?.message,
    updatedAt = now,
  )
}

/**
 * Counted again without a read, from the [listed] rows as the source numbers
 * them. One they didn't give waits for a read, and only stops at the end.
 */
internal fun Probe.recounted(listed: List<ChapterRow>?, count: Count): Probe {
  if (!matched) return this
  fun by(count: Count) =
    toProbe(provider, providerName, ProbeRead.Chapters(listed.orEmpty().inSeason(count), count), updatedAt)
  fun Probe.gives(other: Probe) = latest == other.latest && this.count == other.count && gaps == other.gaps
  val next = by(count)
  // One with no offset is older than the field: the new count may be its own.
  val known = offset == null && next.gives(this) || by(Count(offset ?: 0, end)).gives(this)
  return if (known) next else count.end?.let(::endedAt) ?: this
}

/** shortcut: how many rows are left isn't known, so [Probe.count] is only a limit; only 0 matters. */
private fun Probe.endedAt(end: Int) =
  if (latest <= end) this
  else
    copy(
      latest = end.toDouble(),
      count = minOf(count, end),
      gaps = gaps?.filter { it <= end }?.ifEmpty { null },
      end = end,
      beyond = maxOf(beyond ?: 0, floor(latest).toInt()),
    )

/** 0 when none is numbered. */
internal fun latestOf(numbers: List<Double>) = numbers.maxOrNull()?.coerceAtLeast(0.0) ?: 0.0

/** 12.5 covers 12. */
internal fun chapterGaps(numbers: List<Double>): List<Int> {
  val covered = numbers.mapTo(HashSet()) { floor(it).toInt() }
  return (floor(latestOf(numbers)).toInt() downTo 1).asSequence().filter { it !in covered }.take(MAX_GAPS).toList()
}

/** The last chapter that can be read in order from [read]: the first gap past it stops there. */
private fun reach(latest: Double, gaps: List<Int>, read: Int): Int {
  val last = floor(latest).toInt()
  val gap = gaps.filter { it > read }.minOrNull() ?: return last
  return minOf(last, gap - 1)
}

internal fun Probe.reach(read: Int) = reach(latest, gaps.orEmpty(), read)

internal fun reach(numbers: List<Double>, read: Int) = reach(latestOf(numbers), chapterGaps(numbers), read)

internal fun Probe.unread(read: Int) = (reach(read) - read).coerceAtLeast(0)

internal fun Probe.farBehind(read: Int) = read > 0 && read - latest >= FAR_BEHIND

/** What orders the sources besides what they have. */
internal data class Ranking(
  /** The progress: a gap past it is where a source stops. */
  val read: Int,
  /** Sources whose site has asked for a check: they load slower. */
  val challenged: Set<String>,
  /** The preferred first. */
  val languages: List<String>,
)

/**
 * The most chapters to read in order first. On a tie, one with no gap; then the
 * newest chapter, since a number the series skips leaves a gap in every source.
 */
internal fun bestFirst(probes: Map<String, Probe>, ranking: Ranking): Comparator<SourceItem> {
  val (read, challenged, languages) = ranking
  fun reach(source: SourceItem) = probes[source.id]?.reach(read) ?: -1
  fun newest(source: SourceItem) = probes[source.id]?.let { floor(it.latest).toInt() } ?: -1
  return compareByDescending(::reach)
    .thenBy { reach(it) < newest(it) }
    .thenByDescending(::newest)
    .thenBy { it.id in challenged }
    .thenBy { source -> languages.indexOf(baseLanguage(source.lang)).let { if (it < 0) languages.size else it } }
    .thenBy { it.name.lowercase() }
}

enum class Tone { Neutral, Good, Info, Warning, Bad }

/** What a row says of its source: "+12 c.120 2h". */
data class SourceStatus(val label: String, val tone: Tone, val chapter: String? = null, val age: Ago? = null) {
  val spoken: String
    get() = listOfNotNull(label.inWords(), chapter?.inWords(), age?.spoken).joinToString()
}

/** Derived from the progress, so reading a chapter changes it without a new read. */
internal fun sourceStatus(probe: Probe?, read: Int, now: Long, suspicious: Boolean = false): SourceStatus {
  if (probe == null) return SourceStatus("not scanned", Tone.Neutral)
  val age = timeAgo(probe.updatedAt / 1000, Instant.fromEpochMilliseconds(now))
  if (probe.errored) return SourceStatus("error", Tone.Bad, age = age)
  if (!probe.matched) return SourceStatus("no match", Tone.Warning, age = age)
  val outdated = probe.farBehind(read)
  // The read chapters it lacks: at 189.5 with 190 read, one.
  val behind = if (outdated) 0 else ceil(read - probe.latest).toInt()
  val unread = probe.unread(read)
  val tone =
    when {
      suspicious -> Tone.Warning
      outdated -> Tone.Info
      behind > 0 -> Tone.Warning
      unread > 0 -> Tone.Good
      else -> Tone.Neutral
    }
  val chapter = "c.${numberText(probe.latest)}" + if (suspicious) "?" else ""
  return SourceStatus(if (behind > 0) "-$behind" else "+$unread", tone, chapter, age)
}

private val COUNT = Regex("([+-])(\\d+)")

private fun String.inWords(): String {
  COUNT.matchEntire(this)?.let { return "${it.groupValues[2]} ${if (it.groupValues[1] == "+") "new" else "behind"}" }
  return if (startsWith("c.")) "chapter " + drop(2).replace("?", ", numbers in doubt") else this
}

/** Another source with the manga, to change to in one step. */
data class SourceSwitch(
  val source: SourceItem,
  /** "c.120" */
  val chapter: String,
  /** What it has left to read in order. */
  val unread: Int,
  /** Chapters past both the chosen source and the progress. */
  val ahead: Int,
) {
  val spoken: String
    get() = listOfNotNull(chapter, "+$unread".takeIf { unread > 0 }).joinToString { it.inWords() }
}

/** The furthest first. None is ahead while what the [chosen] one reaches, [own], isn't known. */
internal fun switches(
  sources: List<SourceItem>,
  chosen: String,
  own: Int?,
  judged: Judged,
  probes: Map<String, Probe>,
  read: Int,
): List<SourceSwitch> {
  val readable = readable(sources.map { it.id }, judged, probes).toSet() - chosen
  return sources
    .filter { it.id in readable }
    .map { it to probes.getValue(it.id) }
    .sortedWith(compareByDescending<Pair<SourceItem, Probe>> { it.second.reach(read) }.thenByDescending { it.second.latest })
    .take(MAX_SWITCHES)
    .map { (source, probe) ->
      val ahead = if (own == null) 0 else probe.reach(read) - maxOf(own, read)
      SourceSwitch(source, "c.${numberText(probe.latest)}", probe.unread(read), ahead.coerceAtLeast(0))
    }
}
