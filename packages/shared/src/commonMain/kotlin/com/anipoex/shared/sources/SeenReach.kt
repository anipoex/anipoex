package com.anipoex.shared.sources

import kotlinx.serialization.Serializable

/**
 * The furthest chapter this device's scans have seen, in order, and the source
 * that had it: news is only what is past it. The Expo app's shape.
 */
@Serializable internal data class Seen(val reach: Int, val source: String)

/** What a scan leaves: where its news [since] starts, null with none, and what is [seen] from then on. */
internal class Growth(val since: Int?, val seen: Seen?)

internal fun Kept.furthest(
  sources: List<String>,
  read: Int,
  manga: Int,
  probes: Map<String, Probe> = probes(manga),
): Seen? {
  val counted = counted(probes, season(manga), offsets(manga))
  return readable(sources, judged(manga), counted)
    .map { Seen(counted.getValue(it).reach(read), it) }
    .maxByOrNull { it.reach }
    ?.takeIf { it.reach > 0 }
}

/** As each source answers, so that a rescan started meanwhile doesn't tell the same. */
internal fun Kept.raised(manga: Int, sources: List<String>, read: Int): Seen? {
  val seen = seen["$manga"]
  return furthest(sources, read, manga)?.takeIf { it.reach > (seen?.reach ?: 0) } ?: seen
}

/** Of a scan of [sources] that began with [before]. */
internal fun Kept.growth(manga: Int, sources: List<String>, read: Int, before: Kept): Growth {
  val key = "$manga"
  val probes = probes(manga)
  val last = before.probes(manga)
  // One counted another way has other numbers, not new chapters.
  val moved = probes.keys.filterTo(HashSet()) {
    val old = last[it]
    old?.matched == true && probes.getValue(it).matched && old.offset != probes.getValue(it).offset
  }
  val counting = counted(manga).keys
  val odd = suspicious(sources, judged(manga), probes)
  // Kept while its source fails, not once that one stops counting.
  fun Seen.holds() = source in counting && source !in moved && source !in odd && !judged(manga).excludes(source)

  val now = furthest(sources, read, manga, probes)
  // The probes can be another device's, which has told its own user.
  val reached = before.seen[key]?.takeIf(Seen::holds) ?: furthest(sources, read, manga, last)
  val since = reached?.let { maxOf(read, it.reach) }
  val grown = furthest(sources, read, manga, probes - moved)?.reach ?: 0
  val renumbered = seasons[key] != before.seasons[key] || offsets[key] != before.offsets[key]
  return Growth(
    since?.takeIf { !renumbered && grown > it },
    seen[key]?.takeIf { it.holds() && it.reach >= (now?.reach ?: 0) } ?: now,
  )
}

/** Decided by hand or by AniList, these change which chapters count: the next scan goes by the probes. */
internal fun Kept.forgettingSeen(last: Kept): Kept {
  val tables = listOf(seasons to last.seasons, offsets to last.offsets, pins to last.pins, manual to last.manual)
  val changed = tables.filter { (now, before) -> now !== before }.ifEmpty { return this }
  val left = seen.filterKeys { key -> changed.all { (now, before) -> now[key] == before[key] } }
  return if (left.size == seen.size) this else copy(seen = left)
}
