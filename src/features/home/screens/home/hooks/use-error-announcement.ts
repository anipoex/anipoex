import { useValue } from "@legendapp/state/react";
import { useIsFocused } from "expo-router";
import { useEffect, useRef } from "react";
import { network$ } from "@/state/network";
import { announce } from "@/utils/announce";
import {
  isRefused,
  isRetrying,
  OFFLINE,
  REFUSED,
  TITLE,
} from "../components/sections-error";
import { announcement, type ErrorState } from "../utils/error-announcement";

export const LOADED = "Home loaded";

/**
 * Says Home's error or a retry's outcome on Home, once per change (web remounts
 * the block between columns); a handoff says it only when focus stays put.
 */
export function useErrorAnnouncement(
  error: boolean,
  filled: boolean,
  handingOff: boolean,
) {
  const focused = useIsFocused();
  const retrying = useValue(isRetrying);
  const was = useRef<ErrorState>({
    error: false,
    retrying: false,
    filled: false,
  });

  useEffect(() => {
    const next = { error, retrying, filled };
    const { say, waiting } = focused ? announcement(was.current, next) : {};
    was.current = { ...next, waiting };
    if (say === "loaded") {
      if (!handingOff) announce(LOADED);
    } else if (say === "loading") announce("Loading Home");
    else if (say && isRefused()) announce(REFUSED);
    else if (say)
      announce(network$.online.peek() ? TITLE : `${TITLE}. ${OFFLINE}`);
  }, [error, retrying, filled, focused, handingOff]);
}
