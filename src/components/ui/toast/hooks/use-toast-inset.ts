import { useEffect, useId } from "react";
import { insetClaims$ } from "../utils";

/**
 * Raises toasts `dp` over the screen's foot while mounted; 0 claims nothing.
 * @platform android
 */
export function useToastInset(dp: number) {
  const id = useId();
  useEffect(() => {
    if (!dp) return;
    insetClaims$[id].set(dp);
    return () => insetClaims$[id].delete();
  }, [id, dp]);
}
