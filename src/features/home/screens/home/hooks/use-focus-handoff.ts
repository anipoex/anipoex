import { useValue } from "@legendapp/state/react";
import { useIsFocused } from "expo-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { announce } from "@/utils/announce";
import { isRetrying } from "../components/sections-error";
import { LOADED } from "./use-error-announcement";

// Past the native wait for the reader's own move and search, so it fires once
const HANDOFF_MS = 3000;
// Past this, "Home loaded" alone tells the user
const WAIT_MS = 5000;

/**
 * After a Try again, the title of the section that takes focus once one
 * fills; `focus` watches from the press and arms as the error block leaves.
 */
export function useFocusHandoff(
  error: boolean,
  filled: boolean,
  loaded: string | undefined,
) {
  const focused = useIsFocused();
  const retrying = useValue(isRetrying);
  const [pressed, setPressed] = useState(false);
  const [title, setTitle] = useState<string>();
  if (pressed && !focused) setPressed(false);
  // A viewer, or an empty first section, clears the error before any fills
  else if (pressed && !error && loaded) {
    setPressed(false);
    setTitle(loaded);
  } else if (pressed && error && !retrying) setPressed(false);
  if (title && (error || !focused)) setTitle(undefined);
  const waiting = pressed && !error;
  const now = useRef({ filled, waiting });
  // At commit, before a timer can fire: a passive cleanup may come too late
  useLayoutEffect(() => {
    now.current = { filled, waiting };
  });

  // While watching, "Home loaded" is said here or by the handoff, not on fill
  useEffect(() => {
    if (!waiting) return;
    const gaveUp = setTimeout(() => {
      if (!now.current.waiting) return;
      setPressed(false);
      if (now.current.filled) announce(LOADED);
    }, WAIT_MS);
    return () => clearTimeout(gaveUp);
  }, [waiting]);

  useEffect(() => {
    if (!title) return;
    const done = setTimeout(() => setTitle(undefined), HANDOFF_MS);
    return () => clearTimeout(done);
  }, [title]);

  return {
    onRetry: () => setPressed(true),
    title,
    focus: { watching: pressed || !!title, armed: waiting || !!title },
  };
}
