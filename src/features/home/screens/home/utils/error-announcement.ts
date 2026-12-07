export interface ErrorState {
  error: boolean;
  retrying: boolean;
  /** Home's sections are on screen. */
  filled: boolean;
  /** A retry cleared the error and the sections haven't filled yet. */
  waiting?: boolean;
}

/**
 * Home's error is said as it appears and again when a retry fails; a retry
 * that clears it says Home loaded once the sections fill, since focus leaves.
 */
export function announcement(
  prev: ErrorState,
  next: ErrorState,
): { say?: "error" | "loaded"; waiting?: boolean } {
  if (next.error && (!prev.error || (prev.retrying && !next.retrying)))
    return { say: "error" };
  const retried = (prev.error && prev.retrying) || prev.waiting;
  if (retried && !next.error)
    return next.filled ? { say: "loaded" } : { waiting: true };
  return {};
}
