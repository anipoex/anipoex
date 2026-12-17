import { observe } from "@legendapp/state";
import { localCatalog$ } from "@/features/local-catalog/state/local-catalog";
import { isNetworkError } from "@/graphql/utils";
import { network$ } from "@/state/network";
import { TrackerBusyError } from "../../utils/request";
import { missingSeries } from "../utils/missing-series";
import { canReachMangaUpdates, fetchSeries, series$ } from "./series";

/** Ids read this session: one MangaUpdates has no series for isn't asked again. */
const tried = new Set<string>();
let running = false;

const next = () =>
  missingSeries(
    localCatalog$.docs.peek()?.progress.manga,
    series$.byId.peek(),
  ).find((id) => !tried.has(id));

/** Reads them one at a time; offline or busy waits for a change or reconnect. */
async function fill() {
  if (running) return;
  running = true;
  try {
    for (let id = next(); id && network$.online.peek(); id = next()) {
      try {
        await fetchSeries(id);
      } catch (error) {
        if (isNetworkError(error) || error instanceof TrackerBusyError) break;
        // Gone from MangaUpdates or refused: the others still load.
      }
      tried.add(id);
    }
  } finally {
    running = false;
  }
}

if (canReachMangaUpdates)
  observe(() => {
    // Tracked so a pull or reconnect starts it; `fill` reads them itself.
    if (!network$.online.get() || !localCatalog$.docs.get()) return;
    void fill();
  });
