import { useValue } from "@legendapp/state/react";
import { useIsFocused } from "expo-router";
import { useEffect, useRef } from "react";
import { retrying$ } from "@/features/home/state/section-refresh";
import { network$ } from "@/state/network";
import { announce } from "@/utils/announce";
import { OFFLINE, TITLE } from "../components/sections-error";
import { shouldAnnounce } from "../utils/error-announcement";

/**
 * Says Home's error on Home only, once per change: the block's own mount
 * repeats when web moves it to the other column.
 */
export function useErrorAnnouncement(error: boolean) {
  const focused = useIsFocused();
  const retrying = useValue(retrying$);
  const was = useRef({ error: false, retrying: false });

  useEffect(() => {
    const next = { error, retrying };
    const say = focused && shouldAnnounce(was.current, next);
    was.current = next;
    if (say) announce(network$.online.peek() ? TITLE : `${TITLE}. ${OFFLINE}`);
  }, [error, retrying, focused]);
}
