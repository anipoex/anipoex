import { useRef, useState } from "react";
import { pace } from "@/features/manga/utils/page-pace";

/**
 * Paces a list's paging: past the budget it pauses, its footer shows Load
 * more, and the next `take` (that tap) goes through.
 */
export function usePagePace() {
  const stamps = useRef<number[]>([]);
  const [paused, setPaused] = useState(false);
  return {
    paused,
    /** Counts a page about to load; false when it has to wait for a tap. */
    take: (tapped = false) => {
      const next = pace(stamps.current, Date.now(), paused || tapped);
      stamps.current = next.stamps;
      if (next.go === paused) setPaused(!next.go);
      return next.go;
    },
    /** AniList asked to slow down: the next page waits for a tap. */
    pause: () => setPaused(true),
  };
}
