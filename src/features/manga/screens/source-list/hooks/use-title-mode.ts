import { useObservable, useObserve, useValue } from "@legendapp/state/react";
import { useState } from "react";
import {
  isTitleSearching,
  submitTitleQuery,
  titleQuery$,
} from "@/features/manga/state/title-search";
import type { MangaKey } from "@/features/manga/utils/manga-key";

/**
 * While any source searches, the field holds the title instead of filtering
 * sources. A boolean, so the sheet re-renders only when the mode flips.
 */
export function useTitleMode(key: MangaKey) {
  const searching = useValue(() => isTitleSearching(key));
  // Tracked, not peeked: the Compiler would keep the first render's read.
  const query = useValue(titleQuery$[key]) ?? "";
  // What was typed over the query; an observable, so a keystroke re-renders
  // only what reads it.
  const input$ = useObservable<string | null>(null);
  // The field keeps its text: a pick remounts it, even one repeating the query.
  const [picks, setPicks] = useState(0);
  // A new query, or none as title search ends, remounts the field on the query.
  useObserve(titleQuery$[key], () => input$.set(null));

  const submit = (query: string) => {
    if (query.trim()) void submitTitleQuery(key, query.trim());
  };
  return {
    searching,
    query,
    fieldKey: `titles-${query}-${picks}`,
    submit,
    type: (text: string) => input$.set(text),
    /** The field's text. Tracked: read it in a `Computed`. */
    fieldText: () => input$.get() ?? query,
    pick: (title: string) => {
      input$.set(null);
      setPicks((count) => count + 1);
      submit(title);
    },
  };
}
