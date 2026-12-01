import { otherSources } from "@/features/manga/utils/best-source";
import type { ProbeMap } from "@/features/manga/utils/msu";
import { reachOf, unreadInOrder } from "@/features/manga/utils/source-classify";
import type { Excluded } from "@/features/manga/utils/source-exclusions";

/** Rows the menu lists before "More sources…" opens the sheet. */
const LIMIT = 5;

interface SwitchItem {
  id: string;
  name: string;
  iconUrl?: string;
  latest: number;
  /** Chapters past `read` this source can be read to in order. */
  unread: number;
  /** At least one whole chapter past the selected source and `read`. */
  ahead: boolean;
}

/**
 * The Switch to menu's first rows, furthest first so the sources ahead lead, and
 * whether more sources didn't fit.
 */
export function switchItems(
  sources: { id: string; name: string; iconUrl?: string }[],
  selectedId: string,
  latest: number | undefined,
  read: number,
  excluded: Excluded,
  probes: ProbeMap,
): { items: SwitchItem[]; more: boolean } {
  const others = otherSources(sources, selectedId, read, excluded, probes);
  const items = others.slice(0, LIMIT).map(({ id, name, iconUrl }) => ({
    id,
    name,
    iconUrl,
    latest: probes[id].latest,
    unread: unreadInOrder(probes[id], read),
    ahead:
      latest !== undefined &&
      reachOf(probes[id], read) - Math.max(latest, read) >= 1,
  }));
  return { items, more: others.length > LIMIT };
}
