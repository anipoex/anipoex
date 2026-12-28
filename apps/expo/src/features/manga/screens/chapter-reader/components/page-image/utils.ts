export interface RetryState {
  /** The page list is reloading. */
  reloading: boolean;
  /** The reload replaced the pages, and this row still holds the old one. */
  stale: boolean;
  /** This page's image failed. */
  failed: boolean;
  /** An earlier page here failed, and this one hasn't drawn yet. */
  wasFailed: boolean;
}

// Past this the reader may have moved on: native can't tell, so focus stays.
const FOCUS_WAIT_MS = 5000;

/**
 * Whether a page shows its failed view and its Retry is busy, and whether the
 * new image loads under it: a failed one's would load the old file again.
 */
export function retryView({ reloading, stale, failed, wasFailed }: RetryState) {
  const waiting = stale || wasFailed;
  const busy = reloading || waiting;
  const showFailed = failed || waiting;
  return { busy, showFailed, loading: showFailed && busy && !failed };
}

/** How a tapped Retry ended, once it has: undefined while it hasn't. */
export function retryOutcome(asked: boolean, busy: boolean, failed: boolean) {
  if (!asked || busy) return undefined;
  return failed ? "failed" : "loaded";
}

/** Whether a page that loaded `waited` ms after its Retry may take focus. */
export function mayTakeFocus(waited: number) {
  return waited <= FOCUS_WAIT_MS;
}

/** What a loaded Retry says: focus on the page already says its name. */
export function loadedNews(number: number, focused: boolean) {
  return focused ? "Loaded" : `Page ${number} loaded`;
}
