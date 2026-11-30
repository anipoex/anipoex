import {
  Box,
  SnackbarHost,
  type SnackbarHostRef,
} from "@expo/ui/jetpack-compose";
import { align, fillMaxWidth } from "@expo/ui/jetpack-compose/modifiers";
import { useValue } from "@legendapp/state/react";
import type { ReactNode } from "react";
import { SafeAreaView as SafeAreaViewBase } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";
import { Host } from "../host";
import type { ShowToast, Toast } from "./toast";
import { toastInset$ } from "./utils";

const SafeAreaView = withUniwind(SafeAreaViewBase);

export const ToastProvider = ({ children }: { children: ReactNode }) =>
  children;
export const SheetToastHost = () => null;

// one global host, so `show` threads no ref; context if a screen ever needs
// its own stack.
let host: SnackbarHostRef | null = null;

export function ToastHost() {
  const inset = useValue(toastInset$);
  return (
    <SafeAreaView
      pointerEvents="box-none"
      className="absolute inset-x-0"
      // Moved, not padded: a taller Host would take the bar's taps.
      style={{ bottom: inset }}
    >
      <Host matchContents={{ vertical: true }} className="w-full">
        <Box modifiers={[align("bottomCenter"), fillMaxWidth()]}>
          <SnackbarHost
            ref={(ref) => {
              host = ref;
            }}
          />
        </Box>
      </Host>
    </SafeAreaView>
  );
}

/** @see https://docs.expo.dev/versions/latest/sdk/ui/jetpack-compose/snackbar/ */
const show: ShowToast = (message, options) => {
  host
    ?.showSnackbar({
      message,
      actionLabel: options?.action?.label,
      withDismissAction: true,
      // Compose keeps a snackbar with an action until it's dismissed, and later
      // ones queue behind it: an Undo toast hid every toast after it. `long` is
      // ACTION_TOAST_MS, the other platforms' timeout.
      duration: options?.action ? "long" : "short",
    })
    .then((result) => {
      if (result === "actionPerformed") options?.action?.onAction();
    });
};

// M3 snackbars carry no severity color, so every variant is the same snackbar.
export const toast: Toast = Object.assign(show, {
  info: show,
  success: show,
  warning: show,
  error: show,
});
