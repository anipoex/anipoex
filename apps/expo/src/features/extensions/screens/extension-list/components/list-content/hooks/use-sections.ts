import type { ObservablePrimitive } from "@legendapp/state";
import { useValue } from "@legendapp/state/react";
import { useDeferredValue, useMemo } from "react";
import {
  type Extension,
  type ExtensionFilter,
  languages$,
  toSections,
} from "@/features/extensions";

/**
 * The sections to show, deferred so the filter's own control shows first; the
 * search is read here so only the list rerenders.
 */
export function useSections({
  extensions,
  filter,
  language,
  query$,
}: {
  extensions: Extension[];
  filter: ExtensionFilter;
  language: string | undefined;
  query$: ObservablePrimitive<string>;
}) {
  const shown = {
    filter: useDeferredValue(filter),
    language: useDeferredValue(language),
    search: useDeferredValue(useValue(query$)),
  };
  // A string, so a new array with the same languages changes nothing.
  const preferred = useValue(() => languages$.get().join());

  const sections = useMemo(
    () =>
      toSections(extensions, {
        filter: shown.filter,
        language: shown.language,
        search: shown.search,
        preferred: preferred.split(","),
      }),
    [extensions, shown.filter, shown.language, shown.search, preferred],
  );
  return { sections, shown };
}
