import { useState } from "react";
import type { SourcePage } from "@/features/extensions";
import { announce } from "@/utils/announce";

/**
 * A failed page's Retry: busy while the page list reloads, then while the new
 * page's image is fetched, so the failed view stays until it loads or fails.
 */
export function useRetry(
  page: SourcePage,
  uri: string | undefined,
  failed: boolean,
  onRetry: () => Promise<unknown>,
) {
  const [reloading, setReloading] = useState(false);
  const [retried, setRetried] = useState<SourcePage>();
  // A reload that worked brings new page objects; a failed one keeps this one.
  const fetching = !!retried && retried !== page && !uri && !failed;
  // Settled: a later reload (another page's retry) mustn't show this one failed.
  if (retried && retried !== page && (uri || failed)) setRetried(undefined);

  const retry = () => {
    setReloading(true);
    setRetried(page);
    announce(`Loading page ${page.index + 1}`);
    onRetry().finally(() => setReloading(false));
  };

  return { showFailed: failed || fetching, busy: reloading || fetching, retry };
}
