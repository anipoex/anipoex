import { useValue } from "@legendapp/state/react";
import { mangaDownloads } from "@/features/downloads";
import { isRuntimeAvailable } from "@/features/extensions";
import {
  useCustomLists,
  useListMembership,
} from "@/features/manga/hooks/use-manga-list-counts";
import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { select$, selectedEntries } from "@/features/manga/state/select-mode";
import { queuedMembership } from "@/features/manga/utils/batch-actions";
import { installedMatch } from "@/features/manga/utils/download-args";
import { localMembership } from "@/features/manga/utils/local-edit";
import { entryKey } from "@/features/manga/utils/to-entries";
import type { SelectFacts } from "../utils/select-menus";

/** What the toolbar's menus need of the selection, redrawn when it changes. */
export function useSelectFacts(): SelectFacts {
  const membership = useListMembership();
  const names = useCustomLists()?.map(({ name }) => name) ?? [];
  // A string, so only a real change redraws the toolbar.
  const json = useValue(() => {
    select$.ids.get();
    const picked = selectedEntries();
    // What's still queued, as the actions read it: a batch shows only once sent
    const entries = picked.map((m) =>
      m.key
        ? localMembership(m.key)
        : queuedMembership(
            membership.get(m.mediaListEntry?.id ?? -1),
            pendingEntries$[m.id].get(),
          ),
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
      // shortcut: downloads and scans skip local manga, as their cards do.
      withSource: picked.filter(
        (m) => !m.key && installedMatch(entryKey(m), true),
      ).length,
      withDownloads: picked.filter(
        (m) => !m.key && mangaDownloads(entryKey(m)) > 0,
      ).length,
      sources: isRuntimeAvailable,
    };
    return JSON.stringify(facts);
  });
  return JSON.parse(json);
}
