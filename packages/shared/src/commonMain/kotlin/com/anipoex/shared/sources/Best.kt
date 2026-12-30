package com.anipoex.shared.sources

private const val SUSPICIOUS = 2 * FAR_BEHIND

/** Far past what the other sources have: likely another manga, or other numbers. */
internal fun suspicious(source: String, among: List<SourceItem>, judged: Judged, probes: Map<String, Probe>): Boolean {
  val own = probes[source]?.takeIf { it.matched } ?: return false
  val others =
    among
      .filter { it.id != source && !judged.excludes(it.id) }
      .mapNotNull { probes[it.id]?.takeIf(Probe::matched)?.latest }
      .sorted()
  if (others.size < 2) return false
  val median = (others[(others.size - 1) / 2] + others[others.size / 2]) / 2
  return own.latest - median > SUSPICIOUS
}

/** Those that have the manga and can be trusted. */
internal fun readable(sources: List<SourceItem>, judged: Judged, probes: Map<String, Probe>): List<SourceItem> =
  sources.filter {
    val probe = probes[it.id]
    probe != null &&
      probe.matched &&
      !probe.errored &&
      !judged.excludes(it.id) &&
      !suspicious(it.id, sources, judged, probes)
  }

internal fun best(sources: List<SourceItem>, judged: Judged, probes: Map<String, Probe>, ranking: Ranking): String? =
  readable(sources, judged, probes).minWithOrNull(bestFirst(probes, ranking))?.id

/** Over a pick by hand, only when [best] reaches further, never on a tie. Null to leave it. */
internal fun nextPick(match: SourceMatch?, best: String?, probes: Map<String, Probe>, read: Int): String? {
  if (best == null || best == match?.sourceId) return null
  if (match == null || match.auto) return best
  // A failed read says nothing about how far the chosen source goes.
  val own = probes[match.sourceId]?.takeIf { it.matched && !it.errored } ?: return null
  return best.takeIf { probes.getValue(best).reach(read) > own.reach(read) }
}
