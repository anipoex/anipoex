import { useValue } from "@legendapp/state/react";
import { useDeferredValue, useState } from "react";
import {
  isRuntimeAvailable,
  languages$,
  useInstalledSources,
} from "@/features/extensions";
import { challenged$ } from "@/features/manga/state/challenged";
import { exclusions$, pins$ } from "@/features/manga/state/exclusions";
import { probes$ } from "@/features/manga/state/probes";
import { countedProbes } from "@/features/manga/state/season-offsets";
import { source$ } from "@/features/manga/state/source";
import { titleSearch$ } from "@/features/manga/state/title-search";
import type { MangaKey } from "@/features/manga/utils/manga-key";
import { readMatch } from "@/features/manga/utils/source-match";
import {
  applyOrder,
  byTitleResults,
  splitSources,
  titleGroup,
} from "../utils/split-sources";

const NO_PREFS = { read: 0, challenged: {}, languages: [] };

/** The sources matching the query as available / excluded rows. */
export function useSources({ key, read }: { key: MangaKey; read: number }) {
  const [query, setQuery] = useState("");
  const chosenId = useValue(() => readMatch(source$[key].get())?.sourceId);
  const all = useInstalledSources(chosenId);
  const excluded = useValue(exclusions$[key]) ?? {};
  const pinned = useValue(pins$[key]) ?? {};

  // Ranked live, so a scan sorts the list as each source lands. A string of
  // ids: the sheet re-renders only when the order changes.
  const ranked = useValue(() => {
    const live = splitSources(
      all,
      exclusions$[key].get() ?? {},
      pins$[key].get() ?? {},
      countedProbes(key, probes$[key].get() ?? {}),
      "",
      { read, challenged: challenged$.get(), languages: languages$.get() },
    );
    return [live.available, live.excluded]
      .map((rows) => rows.map((row) => row.source.id).join(" "))
      .join("|");
  });
  const [availableOrder, excludedOrder] = ranked
    .split("|")
    .map((ids) => ids.split(" ").filter(Boolean));
  // The rows' ages count from when the list opened.
  const [openedAt] = useState(Date.now);

  // While searching by title, sources with results come first. A string of
  // groups, so a page landing in a source already listed changes nothing.
  const groups = useValue(() =>
    Object.entries(titleSearch$[key].get() ?? {})
      .map(([id, rail]) => `${id}:${titleGroup(rail)}`)
      .join(" "),
  );
  const groupOf = (id: string) => {
    const found = groups.split(" ").find((entry) => entry.startsWith(`${id}:`));
    return found ? Number(found.slice(id.length + 1)) : 3;
  };

  // Ordered by `ranked` below, so no prefs.
  const split = splitSources(all, excluded, pinned, {}, query, NO_PREFS);
  const available = byTitleResults(
    applyOrder(split.available, availableOrder),
    groupOf,
  );
  const excludedRows = byTitleResults(
    applyOrder(split.excluded, excludedOrder),
    groupOf,
  );
  // Without a query, an empty list means nothing can be picked yet; say why.
  const needle = query.trim();
  const empty = needle
    ? { title: "No sources found" }
    : !isRuntimeAvailable
      ? { title: "Sources run in the Android, iOS and desktop apps" }
      : {
          title: "No sources installed",
          description: "Install an extension from the Extensions tab.",
        };

  return {
    key,
    all,
    query,
    setQuery,
    // Deferred: a row's menu closes, and the search types on, first.
    available: useDeferredValue(available),
    excluded: useDeferredValue(excludedRows),
    empty,
    openedAt,
  };
}
