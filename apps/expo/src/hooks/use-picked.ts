import { useState } from "react";

/**
 * A value kept in the URL, shown as soon as it's picked: `router.setParams`
 * lands commits later, after every navigator has rendered again.
 */
export function usePicked<T>(value: T, onPick: (next: T) => void) {
  const [state, setState] = useState({ value, picked: value });
  // The URL moved (the pick landed, a link, browser Back): it decides again.
  if (state.value !== value) setState({ value, picked: value });

  return [
    state.picked,
    (next: T) => {
      setState({ value, picked: next });
      onPick(next);
    },
  ] as const;
}
