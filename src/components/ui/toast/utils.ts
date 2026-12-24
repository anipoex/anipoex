import type {
  SnackbarHostRef,
  SnackbarShowOptions,
} from "@expo/ui/jetpack-compose";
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

interface Snackbar extends SnackbarShowOptions {
  onAction?: () => void;
}

// Unanswered, oldest first: an unmounted host drops its own, so the next one
// shows them again (a sheet closed right after its Undo toast).
const waiting = new Set<Snackbar>();
let snackbarHost: SnackbarHostRef | null = null;

function raise(snackbar: Snackbar) {
  const { onAction, ...options } = snackbar;
  const on = snackbarHost;
  void on?.showSnackbar(options).then((result) => {
    // Compose says "dismissed" for one dropped with its host too.
    if (result === "dismissed" && on !== snackbarHost) return;
    if (waiting.delete(snackbar) && result === "actionPerformed") onAction?.();
  });
}

/**
 * Shows it in the host on screen, or in the next one to mount.
 * @platform android
 */
export function showSnackbar(snackbar: Snackbar) {
  waiting.add(snackbar);
  raise(snackbar);
}

/**
 * The host on screen, null once it unmounts.
 * @platform android
 */
export function setSnackbarHost(host: SnackbarHostRef | null) {
  snackbarHost = host;
  for (const snackbar of waiting) raise(snackbar);
}
