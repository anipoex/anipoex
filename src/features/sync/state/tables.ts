import type { ObservableParam } from "@legendapp/state";
import { installs$ } from "@/features/extensions/state/installs";
import { cachedProgress } from "@/features/manga/state/cached-progress";
import { exclusions$, pins$ } from "@/features/manga/state/exclusions";
import { manualMatches$ } from "@/features/manga/state/manual-matches";
import { sequelMarks$ } from "@/features/manga/state/next-seasons";
import { probes$ } from "@/features/manga/state/probes";
import type { ReadingPosition } from "@/features/manga/state/reading-positions";
import { readingPositions$ } from "@/features/manga/state/reading-positions";
import { searchHistory$ } from "@/features/manga/state/search-history";
import {
  chapterOffsets$,
  prequels$,
} from "@/features/manga/state/season-offsets";
import { source$ } from "@/features/manga/state/source";
import {
  deadPosition,
  outranksTop,
} from "@/features/manga/utils/reading-position";
import { settings$ } from "@/state/settings";
import { normalizeSettings } from "@/state/settings/utils/migrate";
import type { SyncTable } from "../utils/watch-table";

/** `version` and `device` stay on each device. */
const SETTINGS_LOCAL = new Set(["version", "device"]);

const DAY_MS = 24 * 60 * 60 * 1000;

const table = (
  name: string,
  obs$: ObservableParam,
  depth: number,
  options?: Pick<
    SyncTable,
    | "synced"
    | "normalize"
    | "local"
    | "localYields"
    | "outranks"
    | "purgeAfterMs"
    | "prune"
  >,
): SyncTable => ({ name, obs$, depth, ...options });

// A source can fail on one device and work on another: what a device finds
// about reading it stays there; only what it finds about the source syncs.
const field = (value: unknown, name: string) =>
  value && typeof value === "object"
    ? (value as Record<string, unknown>)[name]
    : undefined;

/** Every store that syncs; the chapter lists, cookies and session never do. */
export const TABLES: SyncTable[] = [
  table("settings", settings$, 1, {
    synced: (key) => !SETTINGS_LOCAL.has(key),
    normalize: normalizeSettings,
  }),
  // A scan's pick follows what reads here; a pick by hand beats it anywhere.
  table("matches", source$, 1, {
    local: (value) => field(value, "auto") === true,
    localYields: true,
  }),
  table("manual-matches", manualMatches$, 2),
  // So a device that never opened the detail numbers a sequel's page too.
  table("prequels", prequels$, 1),
  table("chapter-offsets", chapterOffsets$, 2),
  // Hidden or announced once, a sequel is so on every device.
  table("sequel-marks", sequelMarks$, 2),
  table("exclusions", exclusions$, 2, {
    local: (value) => field(value, "reason") === "error-found",
  }),
  table("pins", pins$, 2),
  table("probes", probes$, 2, {
    local: (value) => field(value, "errored") === true,
  }),
  table("search-history", searchHistory$, 0),
  table("extensions", installs$, 1),
  // Not a history: a read chapter's position goes, its tombstone a day later.
  // One a late device brings back is removed again by the cache's progress.
  table("reading-positions", readingPositions$, 1, {
    purgeAfterMs: DAY_MS,
    prune: (key, value) => deadPosition(value, cachedProgress(Number(key))),
    // A device that hadn't pulled a page read can't drop it by leaving an
    // earlier chapter at its top.
    outranks: (a, b) =>
      !!a && !!b && outranksTop(a as ReadingPosition, b as ReadingPosition),
  }),
];
