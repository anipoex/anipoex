import {
  ObservableHint,
  type OpaqueObject,
  observable,
} from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import { Platform } from "react-native";
import { ObservablePersist } from "@/state/observable-persist";
import { desktop } from "@/utils/desktop";
import { getSeries, type Series } from "../mangaupdates";

/** A series as last read from MangaUpdates, and when. */
export interface CachedSeries extends Series {
  fetchedAt: number;
}

type ById = Record<string, CachedSeries>;

/**
 * MangaUpdates series of the manga tracked from it, on this device only (the
 * gist keeps just their ids). Opaque: read it as `byId.get()?.[id]`.
 */
// shortcut: one table, rewritten whole on each fetch; fine for hundreds of
// series, move to a per-id lookup if a library tracks thousands.
export const series$ = observable({
  byId: undefined as OpaqueObject<ById> | undefined,
});

syncObservable(series$, {
  persist: {
    name: "mangaupdates-series",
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

/** MangaUpdates refuses browser pages; desktop asks through its main process. */
export const canReachMangaUpdates = Platform.OS !== "web" || !!desktop;

export function storeSeries(series: Series, now = Date.now()) {
  series$.byId.set(
    ObservableHint.opaque({
      ...series$.byId.peek(),
      [series.id]: { ...series, fetchedAt: now },
    }),
  );
}

const inFlight = new Map<string, Promise<CachedSeries | undefined>>();

/** Reads the series and caches it; one request per id at a time. */
export function fetchSeries(id: string) {
  const running = inFlight.get(id);
  if (running) return running;
  const request = getSeries(id)
    .then((series) => {
      if (!series) return undefined;
      storeSeries(series);
      return series$.byId.peek()?.[id];
    })
    .finally(() => inFlight.delete(id));
  inFlight.set(id, request);
  return request;
}
