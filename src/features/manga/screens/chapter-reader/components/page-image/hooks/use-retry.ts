import { useEffect, useState } from "react";
import type { SourcePage } from "@/features/extensions";
import { announce } from "@/utils/announce";

/**
 * A failed page's Retry: busy while the page list reloads, then while the new
 * page's image is fetched, so the failed view stays until it loads or fails.
 * Other failed pages turn busy only once the new list is in, not during it.
 * On desktop and for downloads `pageImage` answers at once: no image wait.
 */
export function useRetry(
  page: SourcePage,
  uri: string | undefined,
  failed: boolean,
  wasFailed: boolean,
  onRetry: () => Promise<boolean>,
  onLoaded?: () => void,
) {
  const [reloading, setReloading] = useState(false);
  // The list hands rows the new pages a render after the reload resolves.
  const [replaced, setReplaced] = useState<SourcePage>();
  // This page's Retry was tapped: say how it ended.
  const [asked, setAsked] = useState(false);
  const fetching = page === replaced || (wasFailed && !uri);
  const busy = reloading || fetching;
  const number = page.index + 1;

  useEffect(() => {
    if (!asked || busy) return;
    setAsked(false);
    announce(failed ? `Couldn't load page ${number}` : `Page ${number} loaded`);
    if (!failed) onLoaded?.();
  }, [asked, busy, failed, number, onLoaded]);

  const retry = () => {
    setReloading(true);
    setAsked(true);
    announce(`Loading page ${number}`);
    onRetry()
      .then((done) => done && setReplaced(page))
      .catch(() => {})
      .finally(() => setReloading(false));
  };

  return { showFailed: failed || fetching, busy, retry };
}
