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

/** Whether a page shows its failed view, and whether its Retry is busy. */
export function retryView({ reloading, stale, failed, wasFailed }: RetryState) {
  const waiting = stale || wasFailed;
  return { busy: reloading || waiting, showFailed: failed || waiting };
}

/** How a tapped Retry ended, once it has: undefined while it hasn't. */
export function retryOutcome(asked: boolean, busy: boolean, failed: boolean) {
  if (!asked || busy) return undefined;
  return failed ? "failed" : "loaded";
}
