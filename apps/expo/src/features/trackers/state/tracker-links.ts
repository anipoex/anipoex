import { observable } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import { ObservablePersist } from "@/state/observable-persist";

/**
 * Per AniList manga and tracker, the series the user linked there. Other manga
 * keep theirs in the catalog (`trackers`): read either through `linkOf`.
 */
export const trackerLinks$ = observable<Record<string, Record<string, string>>>(
  {},
);

syncObservable(trackerLinks$, {
  persist: { name: "tracker-links", plugin: ObservablePersist },
});
