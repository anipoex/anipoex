import { observable } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import { ObservablePersist } from "@/state/observable-persist";
import type { MangaKey } from "../utils/manga-key";
import type { ExcludedMap, ExcludeReason, PinnedMap } from "../utils/msu";
import { toggleExcluded } from "../utils/source-exclusions";

/**
 * Per manga, the sources dropped from its list: MSU's `exclusions` layout
 * (gist file `seanime-msu-exclusions.json`).
 */
export const exclusions$ = observable<ExcludedMap>({});

/**
 * Per manga, the sources whose exclusion the user decided by hand: MSU's
 * `pins` map (gist file `seanime-msu-pins.json`).
 */
export const pins$ = observable<PinnedMap>({});

syncObservable(exclusions$, {
  persist: { name: "source-exclusions", plugin: ObservablePersist },
});
syncObservable(pins$, {
  persist: { name: "source-pins", plugin: ObservablePersist },
});

/** Excludes or includes a source by hand; the pin stops a scan undoing it. */
export function decideByHand(
  key: MangaKey,
  sourceId: string,
  exclude: boolean,
  reason: ExcludeReason,
) {
  const next = toggleExcluded(
    exclusions$[key].peek() ?? {},
    pins$[key].peek() ?? {},
    sourceId,
    exclude,
    reason,
    Date.now(),
  );
  exclusions$[key].set(next.excluded);
  pins$[key].set(next.pinned);
}
