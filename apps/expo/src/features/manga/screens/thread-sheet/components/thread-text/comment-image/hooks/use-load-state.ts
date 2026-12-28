import { useState } from "react";

export type LoadState = "loading" | "loaded" | "failed";

/** The image's load state, back to loading when the row shows another URL. */
export function useLoadState(url: string) {
  const [done, setDone] = useState<{ url: string; failed: boolean }>();
  const state: LoadState =
    done?.url !== url ? "loading" : done.failed ? "failed" : "loaded";
  return {
    state,
    onLoad: () => setDone({ url, failed: false }),
    onError: () => setDone({ url, failed: true }),
  };
}
