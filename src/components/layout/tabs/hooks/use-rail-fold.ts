import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import { useState } from "react";

const FOLDED_KEY = "nav-rail";

function readFolded() {
  try {
    const saved = localStorage.getItem(FOLDED_KEY);
    return saved === null ? null : saved === "folded";
  } catch {
    return null;
  }
}

function saveFolded(folded: boolean) {
  try {
    localStorage.setItem(FOLDED_KEY, folded ? "folded" : "open");
  } catch {}
}

/** Folded below xl until the trigger or ⌘B picks a fold, then kept. */
export function useRailFold() {
  const xl = useBreakpoint().isAtLeast("xl");
  // Not the Provider's `storageKey`: it reads its default once, so the fold
  // couldn't follow the width.
  const [folded, setFolded] = useState(readFolded);

  return {
    collapsed: folded ?? !xl,
    onCollapsedChange: (next: boolean) => {
      setFolded(next);
      saveFolded(next);
    },
  };
}
