import Constants from "expo-constants";
import { fetchOrNetworkError, NetworkError } from "@/graphql/utils";
import { desktop } from "@/utils/desktop";
import type { TrackerDefinition } from "../definitions";

const USER_AGENT = `anipoex/${Constants.expoConfig?.version ?? "0"} (+https://github.com/anipoex/anipoex)`;
// Sites that send no Retry-After still want a pause of a few seconds.
const MIN_RETRY_MS = 5_000;
// A longer wait fails at once: nobody waits on a spinner for minutes.
const MAX_RETRY_MS = 60_000;

/** The site answered 429 or 503 twice: it asks us to wait. */
export class TrackerBusyError extends Error {
  name = "TrackerBusyError";
}

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** When each tracker may be asked next; requests queue behind it. */
const nextSlot = new Map<string, Promise<void>>();
/** Until when a tracker asked us to wait (429, 503). */
const blockedUntil = new Map<string, number>();

/** Forgets every queue and wait, so a test starts with no tracker blocked. */
export function resetTrackerRequests() {
  nextSlot.clear();
  blockedUntil.clear();
}

async function takeSlot(tracker: TrackerDefinition) {
  const ready = nextSlot.get(tracker.id) ?? Promise.resolve();
  const mine = ready.then(async () => {
    const blocked = (blockedUntil.get(tracker.id) ?? 0) - Date.now();
    if (blocked > 0) await sleep(blocked);
  });
  nextSlot.set(
    tracker.id,
    mine.then(() => sleep(tracker.minIntervalMs ?? 0)),
  );
  await mine;
}

/** How long a 429 or 503 asks us to wait: seconds or an HTTP date. */
export function retryDelay(retryAfter: string | null, now = Date.now()) {
  const seconds = Number(retryAfter);
  const asked =
    retryAfter && Number.isFinite(seconds)
      ? seconds * 1000
      : Date.parse(retryAfter ?? "") - now;
  return Math.max(MIN_RETRY_MS, Number.isFinite(asked) ? asked : 0);
}

export interface TrackerResponse {
  status: number;
  retryAfter: string | null;
  text: string;
}

async function send(
  url: string,
  init: RequestInit,
  fetchFn: typeof fetch,
): Promise<TrackerResponse> {
  const asked = {
    ...init,
    headers: { ...init.headers, "User-Agent": USER_AGENT },
  };
  if (desktop?.tracker) {
    const res = await desktop.tracker(url, asked);
    if (res.status === 0) throw new NetworkError(`${url} didn't answer`);
    return res;
  }
  const res = await fetchFn(url, asked);
  return {
    status: res.status,
    retryAfter: res.headers.get("Retry-After"),
    text: await res.text(),
  };
}

/**
 * A request to a REST tracker's API: named by our User-Agent, spaced by the
 * tracker's limit, and retried once after the wait a 429 or 503 asks for.
 */
export async function trackerRequest<T>(
  tracker: TrackerDefinition,
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown } = {},
  fetchFn: typeof fetch = fetchOrNetworkError,
): Promise<T> {
  const url = `${tracker.api}${path}`;
  const request: RequestInit = {
    method: init.method ?? "GET",
    headers: {
      Accept: "application/json",
      ...(init.body !== undefined && { "Content-Type": "application/json" }),
    },
    ...(init.body !== undefined && { body: JSON.stringify(init.body) }),
  };
  for (let attempt = 0; ; attempt++) {
    await takeSlot(tracker);
    const res = await send(url, request, fetchFn);
    if (res.status === 429 || res.status === 503) {
      const wait = retryDelay(res.retryAfter);
      // Every request to this tracker waits, not only this one.
      blockedUntil.set(tracker.id, Date.now() + wait);
      if (attempt > 0 || wait > MAX_RETRY_MS)
        throw new TrackerBusyError(`${tracker.name} is busy`);
      continue;
    }
    if (res.status < 200 || res.status >= 300)
      throw new Error(`${tracker.name} answered ${res.status}`);
    return JSON.parse(res.text) as T;
  }
}
