import type { SemanticColor } from "@/components/ui/colors";

// Mirrors manga-source-updates utils/types.ts (and REASONS/config) for gist
// sync; must not drift.

export type AutoBadKind = "not-matched" | "error-found" | "outdated";
export type ResultKind = AutoBadKind | "new" | "up-to-date" | "all-excluded";
export type ExcludeReason = AutoBadKind | "bad-numbering" | "other";

export interface TimestampMeta {
  updatedAt: number;
  deletedAt?: number;
}

export interface ExcludedRecord extends TimestampMeta {
  reason: ExcludeReason;
}

export type PinRecord = TimestampMeta;

export interface ProviderProbe extends TimestampMeta {
  provider: string;
  providerName: string;
  latest: number;
  count: number;
  matched: boolean;
  errored: boolean;
  /** anipoex-only, not in MSU: what the failed read said. */
  error?: string;
  /**
   * anipoex-only, not in MSU: whole numbers 1 to `latest` no chapter covers,
   * newest first, at most `MAX_GAPS`.
   */
  gaps?: number[];
  /**
   * anipoex-only, not in MSU: the chapters taken off the source's numbers
   * when counted (a sequel's season offset); absent from other builds' probes.
   */
  offset?: number;
  /** anipoex-only, not in MSU: the finished manga's end it was counted with. */
  end?: number;
  /** anipoex-only, not in MSU: the last whole chapter past `end`, its sequel's. */
  beyond?: number;
  /** Counted from 1 because neither AniList nor the page title could tell. */
  unsure?: true;
}

export type ProbeMap = Record<string, ProviderProbe>;
export type ExcludedMap = Record<string, Record<string, ExcludedRecord>>;
export type PinnedMap = Record<string, Record<string, PinRecord>>;

export const REASONS: Record<
  ExcludeReason,
  { menu: string; badge: string; color: SemanticColor }
> = {
  outdated: { menu: "Behind / outdated", badge: "behind", color: "info" },
  "bad-numbering": {
    menu: "Wrong chapter numbers",
    badge: "bad numbers",
    color: "warning",
  },
  "not-matched": { menu: "No match", badge: "no match", color: "warning" },
  "error-found": { menu: "Fetch error", badge: "error", color: "destructive" },
  other: { menu: "Other", badge: "manual", color: "secondary" },
};

export const FAR_BEHIND_GAP = 10;
// MSU runs 10, but Hermes keeps a burst's heap: 3 kept ~30 MB less after Scan
// all + Search all, for a 1.2× slower Reading scan (docs/memory.md).
export const PARALLEL_BATCH = 3;

// anipoex-only, not in MSU
export const AUTO_RECHECK_DAYS = 7;
export const SUSPICIOUS_FACTOR = 2;
// Gaps past the newest few rarely sit past the progress, and every probe syncs.
export const MAX_GAPS = 20;
/** A source probed this recently is left out of a list-wide scan. */
export const RECENT_SCAN_MS = 60 * 60_000;

export const mediaKey = (mediaId: number) => String(mediaId);
