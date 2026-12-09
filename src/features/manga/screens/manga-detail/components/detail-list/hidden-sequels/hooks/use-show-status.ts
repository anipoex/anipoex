import { useEffect, useState } from "react";
import { announce } from "@/utils/announce";
import type { useHiddenSequels } from "./use-hidden-sequels";

type Hidden = NonNullable<ReturnType<typeof useHiddenSequels>>;

// After the row settles: TalkBack dropped an announcement made in the same commit.
const ANNOUNCE_MS = 500;

/**
 * Native: once pressed, the row stays, its text the status, until the detail
 * closes or a sequel is hidden again, so focus never has to jump to the top.
 */
export function useShowStatus(hidden: Hidden | undefined) {
  const [shown, setShown] = useState<Hidden>();
  useEffect(() => {
    if (!shown) return;
    const announced = setTimeout(() => announce(shown.shown), ANNOUNCE_MS);
    return () => clearTimeout(announced);
  }, [shown]);
  const show = () => {
    if (!hidden) return;
    setShown(hidden);
    hidden.show();
  };
  return {
    row: hidden ?? shown,
    status: hidden ? undefined : shown?.shown,
    show,
  };
}
