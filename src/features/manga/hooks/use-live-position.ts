import { useValue } from "@legendapp/state/react";
import { useEffect } from "react";
import {
  dropPosition,
  readingPositions$,
} from "@/features/manga/state/reading-positions";
import { mangaKey } from "@/features/manga/utils/manga-key";
import { livePosition } from "@/features/manga/utils/reading-position";

/**
 * Removes the position once its chapter is read. `progress` is undefined
 * while the entry loads (nothing is removed), null off the list.
 */
export function useLivePosition(
  mangaId: number,
  progress: number | null | undefined,
) {
  const key = mangaKey("anilist", mangaId);
  const entry$ = readingPositions$[key];
  const live = useValue(() => livePosition(entry$.get(), progress ?? 0));
  const dead = useValue(() => {
    const saved = entry$.get();
    return progress !== undefined && !!saved && !livePosition(saved, progress);
  });
  useEffect(() => {
    if (dead) dropPosition(key);
  }, [dead, key]);
  return dead ? undefined : live;
}
