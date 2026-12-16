import { useValue } from "@legendapp/state/react";
import { exclusions$ } from "@/features/manga/state/exclusions";
import { probes$, scanning$ } from "@/features/manga/state/probes";
import {
  countedProbes,
  isCounted,
} from "@/features/manga/state/season-offsets";
import type { MangaKey } from "@/features/manga/utils/manga-key";
import type { Source } from "@/features/manga/utils/source";
import { isSuspicious } from "@/features/manga/utils/suspicious";

/**
 * One source's probe, read in its row: a landing re-renders only that row.
 * One that doesn't count as offsets stand reads as not checked yet.
 */
export function useSourceScan(key: MangaKey, id: string, sources: Source[]) {
  const probe = useValue(probes$[key][id]);
  const counted = useValue(() => isCounted(key, id, probes$[key][id].get()));
  return {
    probe: counted ? probe : undefined,
    scanning: useValue(() => scanning$[key][id].get() === true),
    // Re-run on every landing; the row re-renders only when the flag flips.
    suspicious: useValue(() =>
      isSuspicious(
        id,
        sources,
        exclusions$[key].get() ?? {},
        countedProbes(key, probes$[key].get() ?? {}),
      ),
    ),
  };
}
