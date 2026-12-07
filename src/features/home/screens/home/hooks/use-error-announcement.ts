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

/**
 * Says Home's error, or that Home loaded after a retry, on Home only, once
 * per change: the block's own mount repeats when web moves it to the other column.
 */
export function useErrorAnnouncement(error: boolean, filled: boolean) {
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
    if (say === "loaded") announce("Home loaded");
    else if (say && isRefused()) announce(REFUSED);
    else if (say)
      announce(network$.online.peek() ? TITLE : `${TITLE}. ${OFFLINE}`);
  }, [error, retrying, filled, focused]);
}
