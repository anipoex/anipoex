import { useValue } from "@legendapp/state/react";
import { useIsFocused } from "expo-router";
import { useEffect, useState } from "react";
import { isRetrying } from "../components/sections-error";

// Past the native search's second, so it fires once, not again on a return
const HANDOFF_MS = 2000;
// How long a Try again that cleared the error waits for a section to fill
const WAIT_MS = 15_000;

/**
 * The title of the section that takes focus once a Try again loads Home, as
 * the error block it was on leaves; undefined otherwise.
 */
export function useFocusHandoff(error: boolean, loaded: string | undefined) {
  const focused = useIsFocused();
  const retrying = useValue(isRetrying);
  const [pressed, setPressed] = useState(false);
  const [title, setTitle] = useState<string>();
  // A viewer, or an empty first section, clears the error before any fills
  if (pressed && !error && loaded) {
    setPressed(false);
    if (focused) setTitle(loaded);
  } else if (pressed && error && !retrying) setPressed(false);
  if (title && (error || !focused)) setTitle(undefined);
  const waiting = pressed && !error;

  useEffect(() => {
    if (!waiting) return;
    const gaveUp = setTimeout(() => setPressed(false), WAIT_MS);
    return () => clearTimeout(gaveUp);
  }, [waiting]);

  useEffect(() => {
    if (!title) return;
    const done = setTimeout(() => setTitle(undefined), HANDOFF_MS);
    return () => clearTimeout(done);
  }, [title]);

  return { onRetry: () => setPressed(true), title };
}
