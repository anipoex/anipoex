import { useObservable } from "@legendapp/state/react";
import { useDebouncedCallback } from "./use-debounced-callback";

/**
 * A `Stack.SearchBar`'s text, debounced, as an observable: only the results
 * read it, so the screen doesn't rerender while typing.
 */
export function useSearchQuery() {
  const query$ = useObservable("");
  const { run: setQuery } = useDebouncedCallback(
    (text: string) => query$.set(text),
    150,
  );

  return { query$, setQuery };
}
