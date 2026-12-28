import type { Observable } from "@legendapp/state";

/** Calls `listener` with each manga whose record changed, not on load. */
export function onMangaChange(
  stores: Observable<Record<string, unknown>>[],
  listener: (mangaKey: string) => void,
) {
  for (const store$ of stores)
    store$.onChange(({ changes, isFromPersist }) => {
      if (isFromPersist) return;
      const keys = changes.flatMap(({ path, valueAtPath }) =>
        path.length > 0
          ? [String(path[0])]
          : Object.keys((valueAtPath as object | undefined) ?? {}),
      );
      for (const key of new Set(keys)) listener(key);
    });
}
