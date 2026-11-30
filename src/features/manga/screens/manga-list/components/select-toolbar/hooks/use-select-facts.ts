import { useValue } from "@legendapp/state/react";
import { mangaDownloads } from "@/features/downloads";
import { isRuntimeAvailable } from "@/features/extensions";
import {
  useCustomLists,
  useListMembership,
} from "@/features/manga/hooks/use-manga-list-counts";
import { select$, selectedEntries } from "@/features/manga/state/select-mode";
import { installedMatch } from "@/features/manga/utils/download-args";
import type { SelectFacts } from "../utils/select-menus";

/** What the toolbar's menus need of the selection, redrawn when it changes. */
export function useSelectFacts(): SelectFacts {
  const membership = useListMembership();
  const names = useCustomLists()?.map(({ name }) => name) ?? [];
  // A string, so only a real change redraws the toolbar.
  const json = useValue(() => {
    select$.ids.get();
    const picked = selectedEntries();
    const entries = picked.map((m) =>
      membership.get(m.mediaListEntry?.id ?? -1),
    );
    const statuses = new Set(entries.map((e) => e?.status));
    const facts: SelectFacts = {
      count: picked.length,
      status: statuses.size === 1 ? [...statuses][0] : undefined,
      lists: names.map((name) => {
        const n = entries.filter((e) => e?.lists.includes(name)).length;
        return {
          name,
          state: n === 0 ? "off" : n === picked.length ? "on" : "mixed",
        };
      }),
      withSource: picked.filter(({ id }) => installedMatch(id, true)).length,
      withDownloads: picked.filter(({ id }) => mangaDownloads(id) > 0).length,
      sources: isRuntimeAvailable,
    };
    return JSON.stringify(facts);
  });
  return JSON.parse(json);
}
