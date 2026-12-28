import { observable } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import { ObservablePersist } from "@/state/observable-persist";
import { onMangaChange } from "../utils/on-manga-change";
import { pins$ } from "./exclusions";
import { manualMatches$ } from "./manual-matches";
import { onOffsetsChange } from "./season-offsets";

/** The furthest chapter a scan here has seen, and the source that had it. */
export interface SeenReach {
  reach: number;
  source: string;
}

/**
 * Per manga; a scan tells of chapters only past it. Unsynced: each device
 * notifies its own user.
 */
export const seenReach$ = observable<Record<string, SeenReach>>({});

syncObservable(seenReach$, {
  persist: { name: "seen-reach", plugin: ObservablePersist },
});

// Its numbers no longer hold: the next scan compares with the probes instead.
const forget = (key: string) => seenReach$[key].delete();
onOffsetsChange(forget);
onMangaChange([pins$, manualMatches$], forget);
