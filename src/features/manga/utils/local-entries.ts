import type { LocalManga } from "@/features/local-catalog/utils/to-manga";
import { inLocalList } from "@/features/local-catalog/utils/to-manga";
import type { ScoreFormat } from "@/graphql/types.generated";
import type { MangaKey } from "./manga-key";
import { customName, type ListKey } from "./parse-list";
import { scoreScale } from "./score-scale";
import type { CustomList, ListCounts } from "./to-counts";
import type { EntryFields, MangaEntry } from "./to-entries";

/** Whether a local manga belongs in a status or custom list. */
export function inList(manga: LocalManga, key: ListKey) {
  const name = customName(key);
  return name == null
    ? manga.media.mediaListEntry?.status === key
    : inLocalList(manga, name);
}

/** The gist scores out of 100; the list sorts in the viewer's own format. */
function scaled(fields: EntryFields, format: ScoreFormat | null | undefined) {
  if (!fields.score) return fields;
  const { max, step } = scoreScale(format);
  const score = Math.round((fields.score * max) / 100 / step) * step;
  return { ...fields, score };
}

/** AniList's list with the local manga it holds after it. */
export function withLocalEntries(
  entries: MangaEntry[],
  fields: Record<MangaKey, EntryFields>,
  local: LocalManga[],
  key: ListKey,
  format: ScoreFormat | null | undefined,
) {
  const mine = local.filter((manga) => inList(manga, key));
  if (!mine.length) return { entries, fields };
  return {
    entries: [...entries, ...mine.map((manga) => manga.media)],
    fields: {
      ...fields,
      ...Object.fromEntries(
        mine.map((manga) => [manga.key, scaled(manga.fields, format)]),
      ),
    },
  };
}

/** Status totals with local manga added; null stays null until AniList loads. */
export function addLocalCounts(counts: ListCounts, local: LocalManga[]) {
  if (!local.length) return counts;
  const next = { ...counts };
  for (const manga of local) {
    const status = manga.media.mediaListEntry?.status;
    if (status && next[status] != null) next[status] += 1;
  }
  return next;
}

/** The account's custom lists, each counting its local manga too. */
export function addLocalToLists(
  lists: CustomList[] | null,
  local: LocalManga[],
) {
  if (!lists || !local.length) return lists;
  return lists.map((list) => ({
    ...list,
    count: list.count + local.filter((manga) => inList(manga, list.key)).length,
  }));
}
