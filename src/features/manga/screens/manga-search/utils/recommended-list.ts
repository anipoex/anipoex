/**
 * The suggestions to show: as ranked, or AniList's `results` for them (a
 * filter or sort), back in rank order unless a sort was picked. A result
 * filed since the request is no longer ranked, so it's left out.
 */
export function recommendedList<T extends { id: number }>(
  ranked: T[],
  results: T[] | undefined,
  byRank: boolean,
): T[] {
  if (!results) return ranked;
  const rank = new Map(ranked.map((m, i) => [m.id, i]));
  const shown = results.filter((m) => rank.has(m.id));
  return byRank
    ? shown.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0))
    : shown;
}
