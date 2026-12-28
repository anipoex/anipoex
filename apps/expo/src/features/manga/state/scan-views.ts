import { observable } from "@legendapp/state";
import type { MangaKey } from "../utils/manga-key";
import type { SourceMark } from "../utils/scan-activity/utils/marks";

/** What a running scan's progress toast shows (web). */
export interface ScanView {
  key: MangaKey;
  name: string;
  status: string;
  /** 0 to 1, a Scan all's; null loops, for rescans. */
  progress: number | null;
  cover?: string;
  /** Every source the scans probe, found first. */
  marks: SourceMark[];
  /** A Reading scan's place in the list. */
  library?: {
    index: number;
    total: number;
    newSoFar: number;
    /** The manga still finishing behind this one. */
    finishing?: string;
  };
}

/**
 * Per manga with scans running, the view of all of them, and the Reading
 * scan's at `library`; not persisted.
 */
export const scanViews$ = observable<Record<string, ScanView>>({});

/** The route on screen: a scan's toast hides where a screen already shows it. */
export const shownPath$ = observable("");

/** Each view's Stop: an observable would take a function for a computed. */
export const scanStops = new Map<string, () => void>();
