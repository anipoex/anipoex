import { observable, observe } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import * as Device from "expo-device";
import { AppState, Platform } from "react-native";
import { toast } from "@/components/ui/toast";
import { network$, onReconnect } from "@/state/network";
import { ObservablePersist } from "@/state/observable-persist";
import { settings$ } from "@/state/settings";
import { finishOffScreen } from "@/utils/background-time";
import { desktop } from "@/utils/desktop";
import { SyncError } from "../utils/github";
import { serial } from "../utils/serial";
import type { DeviceKind } from "../utils/sync-file";
import {
  retireDevice,
  type SyncDevice,
  type SyncTarget,
  syncTables,
} from "../utils/sync-tables";
import { applying } from "../utils/watch-table";
import { syncMeta$ } from "./sync-meta";
import { TABLES } from "./tables";

/** Waits after a local change, so a scan's burst of writes is one push. */
const DEBOUNCE_MS = 3000;

/**
 * GitHub limits writes per user, so every device shares one budget: a scan's
 * stream of changes pushes at most once a minute. A folder alone has no limit.
 */
const MIN_GAP_MS = 60_000;

/** Minutes between syncs while the app is open, until the device picks. */
export const DEFAULT_SYNC_MINUTES = 5;

/** How the other devices list this one. */
const DEVICE_NAME =
  Platform.OS === "web"
    ? desktop
      ? "Mac"
      : "Browser"
    : Platform.OS === "android"
      ? // The name set on the phone ("Galaxy S23 Ultra"), not its model code.
        (Device.deviceName ?? Device.modelName ?? "Android")
      : // iOS hands apps a generic "iPhone" for deviceName.
        (Device.modelName ?? "iPhone");

/** What this device is, for its icon on the others. */
export const DEVICE_KIND: DeviceKind =
  Platform.OS === "web"
    ? desktop
      ? "computer"
      : "browser"
    : Device.deviceType === Device.DeviceType.TABLET
      ? "tablet"
      : "phone";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Where a device syncs: GitHub's gist, a synced folder, or both. */
export type TargetKey = "gist" | "folder";

export interface TargetState {
  /** Per table, the hash of the file this device last wrote there. */
  pushed: Record<string, string>;
  lastSync?: number;
  /** The last sync's failure; cleared by the next one that lands. */
  error?: { kind: SyncError["kind"]; message: string };
}

/** Persisted, so the Sync section reads right after a relaunch. */
export const syncState$ = observable({
  targets: {} as Partial<Record<TargetKey, TargetState>>,
  /** The devices whose files the last syncs read, this one included. */
  devices: [] as SyncDevice[],
});

syncObservable(syncState$, {
  persist: { name: "sync-state", plugin: ObservablePersist },
});

// Builds before folders kept the gist's state at the top: carry it over, or
// each device would re-upload every file and announce its first merge again.
const legacy = syncState$.peek() as {
  pushed?: Record<string, string>;
  lastSync?: number;
};
if (legacy.pushed && !syncState$.targets.gist.peek()) {
  syncState$.targets.gist.set({
    pushed: legacy.pushed,
    lastSync: legacy.lastSync,
  });
}
for (const key of ["pushed", "lastSync", "error"]) {
  if (key in legacy)
    (syncState$ as unknown as Record<string, { delete(): void }>)[key].delete();
}

/** The targets a sync is running against now. */
export const syncing$ = observable<Partial<Record<TargetKey, boolean>>>({});

/** When the sync a local change asked for runs, in ms; null when none waits. */
export const nextSync$ = observable<number | null>(null);

const targets = new Map<TargetKey, SyncTarget>();

/** Targets that asked to wait, until when; asking again only adds refusals. */
const paused = new Map<TargetKey, number>();

/** Work another feature runs after the tables in each sync, in its lock. */
const jobs = new Map<string, () => Promise<void>>();

/** `run` keeps its own errors: one that throws is ignored, not retried. */
export const addSyncJob = (name: string, run: () => Promise<void>) =>
  void jobs.set(name, run);

/** When the last sync started, so a burst of changes waits for the gap. */
let lastRun = 0;

/** Every device seen on any target, each at its newest change. */
const mergeDevices = (lists: SyncDevice[][]) => {
  const byId = new Map<string, SyncDevice>();
  for (const device of lists.flat()) {
    const seen = byId.get(device.id);
    if (!seen || device.lastChange > seen.lastChange)
      byId.set(device.id, device);
  }
  return [...byId.values()];
};

async function syncWith(key: TargetKey, target: SyncTarget, device: string) {
  const state$ = syncState$.targets[key];
  syncing$[key].set(true);
  try {
    const first = state$.lastSync.peek() === undefined;
    const { pulled, devices } = await syncTables({
      tables: TABLES,
      meta$: syncMeta$,
      pushed$: state$.pushed,
      device,
      deviceName: DEVICE_NAME,
      deviceKind: DEVICE_KIND,
      target,
    });
    // A target that was stopped meanwhile keeps no state.
    if (targets.get(key) !== target) return [];
    state$.assign({ lastSync: Date.now(), error: undefined });
    // One word on the first merge, which may change what the screens show.
    if (first) {
      const others = devices.filter((d) => d.id !== device).length;
      toast.success(
        others
          ? `Merged with ${plural(others, "device")} · ${plural(pulled, "change")}`
          : "Sync is on",
      );
    }
    return devices;
  } catch (error) {
    // Kept for the Sync section; the next trigger tries again.
    if (error instanceof SyncError && error.retryAt) {
      paused.set(key, error.retryAt);
    }
    if (targets.get(key) === target) {
      state$.error.set({
        kind: error instanceof SyncError ? error.kind : "other",
        message: error instanceof Error ? error.message : String(error),
      });
    }
    return undefined;
  } finally {
    syncing$[key].delete();
  }
}

// Fast Refresh of a module this imports (toast) leaves a second engine
// running: one lock for every copy keeps their syncs from overlapping.
const shared = globalThis as { __syncLock?: Promise<void> };

/** Syncs with every target now, or once more right after the sync running. */
export const requestSync = serial(async () => {
  const run = (shared.__syncLock ?? Promise.resolve()).then(syncAll);
  shared.__syncLock = run.catch(() => {});
  await run;
});

async function syncAll() {
  const device = settings$.device.id.peek();
  nextSync$.set(null);
  if (!device || !targets.size) return;
  lastRun = Date.now();
  const seen: SyncDevice[][] = [];
  let failed = false;
  // One after the other: both write this device's stamps and stores.
  for (const [key, target] of targets) {
    if ((paused.get(key) ?? 0) > Date.now()) {
      failed = true;
      continue;
    }
    if (key === "gist" && !network$.online.peek()) {
      failed = true;
      continue;
    }
    const found = await syncWith(key, target, device);
    if (found) seen.push(found);
    else failed = true;
  }
  // A target that failed keeps the devices last seen, or they'd drop off.
  if (failed) seen.push(syncState$.devices.peek());
  const devices = mergeDevices(seen);
  if (devices.length) syncState$.devices.set(devices);
  for (const run of jobs.values()) await run().catch(() => {});
}

/**
 * Undefined stops the target and forgets its state. Files the target lacks (a
 * new gist, an empty folder) are written whole on its first sync.
 */
export function setSyncTarget(key: TargetKey, next: SyncTarget | undefined) {
  paused.delete(key);
  if (next) {
    targets.set(key, next);
    void requestSync();
    return;
  }
  targets.delete(key);
  syncState$.targets[key].delete();
  if (!targets.size) syncState$.devices.set([]);
}

/**
 * Takes this device's files off, so others stop listing it, only when another
 * device's file holds every record in them: removing them then loses nothing.
 */
export async function leaveTarget(key: TargetKey) {
  const target = targets.get(key);
  const device = settings$.device.id.peek();
  await requestSync();
  // A write that failed partway may have taken a file off with its changes.
  const failed = !!syncState$.targets[key].error.peek();
  setSyncTarget(key, undefined);
  if (!target || !device) return "kept";
  if (failed) return "failed";
  try {
    return (await retireDevice({ tables: TABLES, device, target }))
      ? "removed"
      : "kept";
  } catch {
    return "failed";
  }
}

/**
 * Runs once a sync has carried all its records into this device's files, so
 * nothing is lost; a device still in use writes its files again.
 */
export async function forgetDevice(id: string) {
  await requestSync();
  let removed = true;
  for (const target of targets.values()) {
    try {
      removed =
        (await retireDevice({ tables: TABLES, device: id, target })) && removed;
    } catch {
      removed = false;
    }
  }
  if (removed) {
    syncState$.devices.set(
      syncState$.devices.peek().filter((device) => device.id !== id),
    );
  }
  return removed;
}

let debounce: ReturnType<typeof setTimeout> | undefined;
syncMeta$.onChange(({ isFromPersist }) => {
  if (isFromPersist || applying.current || !targets.size) return;
  clearTimeout(debounce);
  const gap = targets.has("gist") ? lastRun + MIN_GAP_MS - Date.now() : 0;
  // A change made as the app leaves (the reader saving its page) comes after
  // the background listener below, and off screen a timer never fires.
  if (AppState.currentState === "background" && gap <= 0) {
    void finishOffScreen("Sync", requestSync);
    return;
  }
  const wait = Math.max(DEBOUNCE_MS, gap);
  nextSync$.set(Date.now() + wait);
  debounce = setTimeout(() => void requestSync(), wait);
});

AppState.addEventListener("change", (state) => {
  if (state === "active") void requestSync();
  // A due sync goes now, before its gap: off screen its timer never fires.
  else if (state === "background" && nextSync$.peek() !== null) {
    clearTimeout(debounce);
    void finishOffScreen("Sync", requestSync);
  }
});

// Brings other devices' changes into an app left open; 0 leaves it to the
// other triggers.
observe((e) => {
  const minutes = settings$.device.syncInterval.get() ?? DEFAULT_SYNC_MINUTES;
  if (!minutes) return;
  const timer = setInterval(() => {
    if (AppState.currentState === "active") void requestSync();
  }, minutes * 60_000);
  e.onCleanup = () => clearInterval(timer);
});

onReconnect(() => void requestSync());
