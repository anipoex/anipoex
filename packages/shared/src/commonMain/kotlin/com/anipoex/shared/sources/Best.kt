package com.anipoex.shared.sources

private const val SUSPICIOUS = 2 * FAR_BEHIND

/** Those far past what the others have: likely another manga, or other numbers. */
internal fun suspicious(among: Collection<String>, judged: Judged, probes: Map<String, Probe>): Set<String> {
  val latest = among.mapNotNull { id -> probes[id]?.takeIf { it.matched }?.let { id to it.latest } }
  val counted = latest.filter { !judged.excludes(it.first) }.map { it.second }.sorted()
  // The library asks this of every manga, and here almost all of them end.
  if (counted.size < 2 || latest.maxOf { it.second } - counted.first() <= SUSPICIOUS) return emptySet()
  return latest
    .filter { (source, own) ->
      val others = if (judged.excludes(source)) counted else counted - own
      others.size >= 2 && own - (others[(others.size - 1) / 2] + others[others.size / 2]) / 2 > SUSPICIOUS
    }
    .mapTo(HashSet()) { it.first }
}

/** Those that have the manga and can be trusted. */
internal fun readable(sources: Collection<String>, judged: Judged, probes: Map<String, Probe>): List<String> {
  val odd = suspicious(sources, judged, probes)
  return sources.filter { probes[it]?.run { matched && !errored } == true && !judged.excludes(it) && it !in odd }
}

internal fun best(sources: List<SourceItem>, judged: Judged, probes: Map<String, Probe>, ranking: Ranking): String? {
  val readable = readable(sources.map { it.id }, judged, probes).toSet()
  return sources.filter { it.id in readable }.minWithOrNull(bestFirst(probes, ranking))?.id
}

/** Over a pick by hand, only when [best] reaches further, never on a tie. Null to leave it. */
internal fun nextPick(match: SourceMatch?, best: String?, probes: Map<String, Probe>, read: Int): String? {
  if (best == null || best == match?.sourceId) return null
  if (match == null || match.auto) return best
  // A failed read says nothing about how far the chosen source goes.
  val own = probes[match.sourceId]?.takeIf { it.matched && !it.errored } ?: return null
  return best.takeIf { probes.getValue(best).reach(read) > own.reach(read) }
}
