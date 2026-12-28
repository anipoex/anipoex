import { observe } from "@legendapp/state";
import { AppState } from "react-native";
import { localCatalog$ } from "@/features/local-catalog/state/local-catalog";
import { isNetworkError } from "@/graphql/utils";
import { network$ } from "@/state/network";
import { canReach, trackers } from "../registry";
import type { TrackerId } from "../tracker";
import { missingSeries } from "../utils/missing-series";
import { TrackerBusyError } from "../utils/request";
import { fetchSeries, seriesOf } from "./series";

// Off screen Android skips the gap between requests (`utils/pause/`).
const canAsk = () =>
  network$.online.peek() && AppState.currentState !== "background";

function filler(tracker: TrackerId) {
  /** Ids read this session: one the site has no series for isn't asked again. */
  const tried = new Set<string>();
  let running = false;

  const next = () =>
    missingSeries(
      tracker,
      localCatalog$.docs.peek()?.progress.manga,
      seriesOf(tracker).byId.peek(),
    ).find((id) => !tried.has(id));

  /** Reads them one at a time; offline or busy waits for a change or reconnect. */
  return async () => {
    if (running) return;
    running = true;
    try {
      for (let id = next(); id && canAsk(); id = next()) {
        try {
          await fetchSeries(tracker, id);
        } catch (error) {
          if (isNetworkError(error) || error instanceof TrackerBusyError) break;
          // Gone from the site or refused: the others still load.
        }
        tried.add(id);
      }
    } finally {
      running = false;
    }
  };
}

for (const { id } of trackers.filter(canReach)) {
  const fill = filler(id);
  observe(() => {
    // Tracked so a pull or reconnect starts it; `fill` reads them itself.
    if (!network$.online.get() || !localCatalog$.docs.get()) return;
    void fill();
  });
  AppState.addEventListener("change", (state) => {
    if (state === "active") void fill();
  });
}
