export interface ErrorState {
  error: boolean;
  retrying: boolean;
}

/** Home's error is said as it appears and again when a retry fails. */
export const shouldAnnounce = (prev: ErrorState, next: ErrorState) =>
  next.error && (!prev.error || (prev.retrying && !next.retrying));
