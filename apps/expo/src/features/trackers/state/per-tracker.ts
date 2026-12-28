import { trackers } from "../registry";
import type { TrackerId } from "../tracker";

/** One `make(id)` per tracker, the registered ones at once. */
export function perTracker<T>(make: (id: TrackerId) => T) {
  const made = new Map(trackers.map(({ id }) => [id, make(id)]));
  return (id: TrackerId): T => {
    const value = made.get(id) ?? make(id);
    made.set(id, value);
    return value;
  };
}
