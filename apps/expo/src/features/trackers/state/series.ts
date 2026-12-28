import {
  ObservableHint,
  type OpaqueObject,
  observable,
} from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import { ObservablePersist } from "@/state/observable-persist";
import { trackerOf } from "../registry";
import type { Series, TrackerId } from "../tracker";
import { perTracker } from "./per-tracker";

/** A series as last read from its site, and when. */
export interface CachedSeries extends Series {
  fetchedAt: number;
}

type ById = Record<string, CachedSeries>;

/**
 * A tracker's series of the manga tracked from it, on this device only (the
 * gist keeps just their ids). Opaque: read it as `byId.get()?.[id]`.
 */
// shortcut: one table, rewritten whole on each fetch; fine for hundreds of
// series, move to a per-id lookup if a library tracks thousands.
export const seriesOf = perTracker((tracker) => {
  const series$ = observable({
    byId: undefined as OpaqueObject<ById> | undefined,
  });
  syncObservable(series$, {
    persist: {
      name: `${tracker}-series`,
      plugin: ObservablePersist,
      transform: {
        load: (value?: { byId?: ById }) =>
          value && {
            ...value,
            byId: value.byId && ObservableHint.opaque(value.byId),
          },
      },
    },
  });
  return series$;
});

export function storeSeries(
  tracker: TrackerId,
  series: Series,
  now = Date.now(),
) {
  const { byId } = seriesOf(tracker);
  byId.set(
    ObservableHint.opaque({
      ...byId.peek(),
      [series.id]: { ...series, fetchedAt: now },
    }),
  );
}

const inFlight = new Map<string, Promise<CachedSeries | undefined>>();

/** Reads the series and caches it; one request per id at a time. */
export function fetchSeries(tracker: TrackerId, id: string) {
  const key = `${tracker}:${id}`;
  const running = inFlight.get(key);
  if (running) return running;
  const request = trackerOf(tracker)
    .getSeries(id)
    .then((series) => {
      if (!series) return undefined;
      storeSeries(tracker, series);
      return seriesOf(tracker).byId.peek()?.[id];
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}
