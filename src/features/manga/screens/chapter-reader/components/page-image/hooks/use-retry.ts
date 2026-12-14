import { useEffect, useRef, useState } from "react";
import type { SourcePage } from "@/features/extensions";
import { announce } from "@/utils/announce";
import { loadedNews, retryOutcome, retryView } from "../utils";

/**
 * A failed page's Retry: busy while the page list reloads, then until the new
 * page's image draws or fails, so the failed view stays till the outcome.
 * Other failed pages turn busy only once the new list is in, not during it.
 */
export function useRetry(
  page: SourcePage,
  failed: boolean,
  wasFailed: boolean,
  onRetry: () => Promise<boolean>,
  /** Moves focus to the loaded page, given the ms since Retry; true if it did. */
  onLoaded: (waited: number) => boolean,
) {
  const [reloading, setReloading] = useState(false);
  // The list hands rows the new pages a render after the reload resolves.
  const [replaced, setReplaced] = useState<SourcePage>();
  // This page's Retry was tapped: say how it ended.
  const [asked, setAsked] = useState(false);
  const askedAt = useRef(0);
  const { busy, showFailed, loading } = retryView({
    reloading,
    stale: page === replaced,
    failed,
    wasFailed,
  });
  const outcome = retryOutcome(asked, busy, failed);
  const number = page.index + 1;

  useEffect(() => {
    if (!outcome) return;
    setAsked(false);
    if (outcome === "failed") announce(`Couldn't load page ${number}`);
    else {
      const focused = onLoaded(Date.now() - askedAt.current);
      // Queued after the label focus says, or VoiceOver cuts one of them
      announce(loadedNews(number, focused), { queue: focused });
    }
  }, [outcome, number, onLoaded]);

  const retry = () => {
    setReloading(true);
    setAsked(true);
    askedAt.current = Date.now();
    announce(`Loading page ${number}`);
    onRetry()
      .then((done) => done && setReplaced(page))
      .catch(() => {})
      .finally(() => setReloading(false));
  };

  return { showFailed, busy, loading, retry };
}
