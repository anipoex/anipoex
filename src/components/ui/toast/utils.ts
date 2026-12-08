import { observable } from "@legendapp/state";
import { AccessibilityInfo } from "react-native";

/** What floats at the screen's foot, by who put it there: its room, in dp. */
export const insetClaims$ = observable<Record<string, number>>({});

/**
 * Room the highest of those takes: toasts rise above it.
 * @platform android
 */
export const toastInset$ = observable(() =>
  Math.max(0, ...Object.values(insetClaims$.get())),
);

let screenReader = false;
void AccessibilityInfo.isScreenReaderEnabled().then((on) => {
  screenReader = on;
});
AccessibilityInfo.addEventListener("screenReaderChanged", (on) => {
  screenReader = on;
});

/** With one on, an action toast waits for the user, not a timer. */
export const screenReaderOn = () => screenReader;
