import Constants from "expo-constants";
import { fetchOrNetworkError, NetworkError } from "@/graphql/utils";
import { desktop } from "@/utils/desktop";
import type { TrackerDefinition } from "../definitions";
import { pause } from "./pause";

const USER_AGENT = `anipoex/${Constants.expoConfig?.version ?? "0"} (+https://github.com/anipoex/anipoex)`;
// Sites that send no Retry-After still want a pause of a few seconds.
const MIN_RETRY_MS = 5_000;
// A longer wait fails at once: nobody waits on a spinner for minutes.
const MAX_RETRY_MS = 60_000;

/** The site answered with an error; from 500 up, its server failed. */
export class TrackerError extends Error {
  name = "TrackerError";
  constructor(
    tracker: TrackerDefinition,
    readonly status: number,
  ) {
    super(`${tracker.name} answered ${status}`);
  }
}

/** A 401: the token no longer works, or the sign-in was wrong. */
export class TrackerAuthError extends TrackerError {
  name = "TrackerAuthError";
}

/** The site asked us to wait twice in a row, or for minutes. */
export class TrackerBusyError extends Error {
  name = "TrackerBusyError";
}

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** When each tracker may be asked next; requests queue behind it. */
const nextSlot = new Map<string, Promise<void>>();
/** Statuses that ask us to wait; MangaUpdates' 412 is 5 s between updates. */
const WAIT = new Set([412, 429, 503]);
/** Until when a tracker asked us to wait. */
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
    mine.then(() => pause(tracker.minIntervalMs ?? 0)),
  );
  await mine;
}

/** How long a `WAIT` answer asks us to wait: seconds or an HTTP date. */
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
 * tracker's limit, and retried once after the wait a `WAIT` answer asks for.
 */
export async function trackerRequest<T>(
  tracker: TrackerDefinition,
  path: string,
  init: {
    method?: "GET" | "POST" | "PUT" | "DELETE";
    body?: unknown;
    token?: string;
  } = {},
  fetchFn: typeof fetch = fetchOrNetworkError,
): Promise<T> {
  const url = `${tracker.api}${path}`;
  const request: RequestInit = {
    method: init.method ?? "GET",
    headers: {
      Accept: "application/json",
      ...(init.body !== undefined && { "Content-Type": "application/json" }),
      ...(init.token && { Authorization: `Bearer ${init.token}` }),
    },
    ...(init.body !== undefined && { body: JSON.stringify(init.body) }),
  };
  for (let attempt = 0; ; attempt++) {
    await takeSlot(tracker);
    const res = await send(url, request, fetchFn);
    if (WAIT.has(res.status)) {
      const wait = retryDelay(res.retryAfter);
      // Every request to this tracker waits, not only this one.
      blockedUntil.set(tracker.id, Date.now() + wait);
      if (attempt > 0 || wait > MAX_RETRY_MS)
        throw new TrackerBusyError(`${tracker.name} is busy`);
      continue;
    }
    if (res.status === 401) throw new TrackerAuthError(tracker, res.status);
    if (res.status < 200 || res.status >= 300)
      throw new TrackerError(tracker, res.status);
    // A write can answer with no body.
    return (res.text ? JSON.parse(res.text) : undefined) as T;
  }
}
