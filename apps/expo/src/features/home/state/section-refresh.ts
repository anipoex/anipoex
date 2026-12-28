import { observable } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import { AppState } from "react-native";
import { hasReads, refreshReads } from "@/features/stats/state/reading-stats";
import { cache, client } from "@/graphql/client";
import { heldUntil, holdFor, rateLimitWait } from "@/graphql/utils";
import { onReconnect } from "@/state/network";
import { ObservablePersist } from "@/state/observable-persist";
import { session$ } from "@/state/session";
import type { SectionId } from "../constants";
import {
  HomeSectionsDocument,
  type HomeSectionsQuery,
} from "../graphql/home-sections.generated";
import { sectionVariables } from "../utils/section-variables";
import { staleSections } from "../utils/stale-sections";

// Enough to fill a cold Home quickly without a burst of all nine at once
const MAX_IN_FLIGHT = 3;

/** When each section last came from AniList: this device only, not synced. */
const fetchedAt$ = observable<Partial<Record<SectionId, number>>>({});
syncObservable(fetchedAt$, {
  persist: { name: "home-fetched", plugin: ObservablePersist },
});

/** A section of one viewer: a sign-in mid-fetch never mixes two accounts. */
export const sectionKey = (userId: number, id: SectionId) => `${userId}:${id}`;

const fetching = new Set<string>();
/** When a section last failed, by `sectionKey`; cleared once it loads. */
export const sectionFailedAt$ = observable<Record<string, number>>({});
/** A Try again runs: its failures stay shown until a section loads. */
export const retrying$ = observable(false);

interface Shown {
  ids: SectionId[];
  userId: number;
}

let shown: Shown | undefined;
const waiting: { id: SectionId; userId: number }[] = [];
let inFlight = 0;
let wake: ReturnType<typeof setTimeout> | undefined;
// Set by Try again until the next check queues: that check skips the wait
let skipWait = false;
// Not imported here: its launch runs on import, which a test of this one
// would trigger under its own mocks.
let sendFirst: () => Promise<void> = async () => {};

/** Sends the queued changes before any section, given by Home's hook. */
export const sendFirstWith = (send: () => Promise<void>) => {
  sendFirst = send;
};

const variables = (id: SectionId, userId: number) =>
  sectionVariables([id], userId, new Date());

/** Looks again once AniList's wait is over. */
function recheckAfterHold() {
  clearTimeout(wake);
  wake = setTimeout(recheck, Math.max(0, heldUntil() - Date.now()));
}

async function fetchSection(id: SectionId, userId: number) {
  const key = sectionKey(userId, id);
  fetching.add(key);
  try {
    // Your reading pages the viewer's activity, outside Home's query
    if (id === "reading") await refreshReads(userId, false);
    else
      await client.query({
        query: HomeSectionsDocument,
        variables: variables(id, userId),
        fetchPolicy: "network-only",
        // Home shows "Couldn't load Home" when nothing loaded; a stale section
        // that fails stays as it was.
        context: { silent: true },
      });
    fetchedAt$[id].set(Date.now());
    sectionFailedAt$[key].delete();
  } catch (error) {
    const wait = rateLimitWait(error);
    if (wait) {
      // Not failed: it goes again, with the rest, once the wait is over
      holdFor(wait);
      waiting.length = 0;
      recheckAfterHold();
    } else sectionFailedAt$[key].set(Date.now());
  } finally {
    fetching.delete(key);
    if (shown && shown.userId !== userId) recheck();
  }
}

function pump() {
  while (inFlight < MAX_IN_FLIGHT && Date.now() >= heldUntil()) {
    const job = waiting.shift();
    if (!job) {
      if (!inFlight) retrying$.set(false);
      return;
    }
    // Signed out or switched since it was queued
    if (job.userId !== session$.user.peek()?.id) continue;
    inFlight++;
    void fetchSection(job.id, job.userId).finally(() => {
      inFlight--;
      pump();
    });
  }
}

/**
 * Queues each stale section, in the order shown, after the pending changes:
 * AniList's older entries would cover the queued ones.
 */
function refresh({ ids, userId }: Shown) {
  if (Date.now() < heldUntil()) return recheckAfterHold();
  void sendFirst().finally(() => {
    if (Date.now() < heldUntil()) return recheckAfterHold();
    const cached = (id: SectionId) =>
      id === "reading"
        ? hasReads(userId)
        : cache.readQuery({
            query: HomeSectionsDocument,
            variables: variables(id, userId),
          })?.[id as keyof HomeSectionsQuery] !== undefined;
    const failedAt = Object.fromEntries(
      ids.map((id) => [id, sectionFailedAt$[sectionKey(userId, id)].peek()]),
    );
    const times = {
      fetchedAt: fetchedAt$.peek(),
      failedAt: skipWait ? {} : failedAt,
    };
    for (const id of staleSections(ids, times, Date.now(), cached)) {
      const queued = waiting.some((j) => j.id === id && j.userId === userId);
      if (!queued && !fetching.has(sectionKey(userId, id)))
        waiting.push({ id, userId });
    }
    skipWait = false;
    pump();
  });
}

/** Asks AniList again for what's stale or failed on the Home shown. */
export function recheck() {
  if (shown) refresh(shown);
}

/** Try again: asks for the failed sections now, without the minute's wait. */
export function retry() {
  if (!shown) return;
  skipWait = true;
  retrying$.set(true);
  refresh(shown);
}

/** What the focused Home shows; checks it now. */
export function showSections(next: Shown) {
  shown = next;
  recheck();
}

/** Called as a Home leaves: clears only what that Home set. */
export function clearSections(was: Shown) {
  if (shown === was) shown = undefined;
}

AppState.addEventListener("change", (state) => {
  if (state === "active") recheck();
});
// Back online: what failed offline goes again without the minute's wait
onReconnect(retry);
