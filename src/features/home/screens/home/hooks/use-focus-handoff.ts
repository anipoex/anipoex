import { useValue } from "@legendapp/state/react";
import { useEffect, useState } from "react";
import { isRetrying } from "../components/sections-error";

// Past the native search's second, so it fires once, not again on a return
const HANDOFF_MS = 2000;

/**
 * The title of the section that takes focus once a Try again loads Home, as
 * the error block it was on leaves; undefined otherwise.
 */
export function useFocusHandoff(error: boolean, loaded: string | undefined) {
  const retrying = useValue(isRetrying);
  const [pressed, setPressed] = useState(false);
  const [title, setTitle] = useState<string>();
  if (pressed && !error) {
    setPressed(false);
    setTitle(loaded);
  } else if (pressed && !retrying) setPressed(false);
  if (title && error) setTitle(undefined);

  useEffect(() => {
    if (!title) return;
    const done = setTimeout(() => setTitle(undefined), HANDOFF_MS);
    return () => clearTimeout(done);
  }, [title]);

  return { onRetry: () => setPressed(true), title };
}
