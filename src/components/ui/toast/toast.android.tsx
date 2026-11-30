import {
  AnimatedVisibility,
  Box,
  Column,
  EnterTransition,
  ExitTransition,
  Shape,
  SnackbarHost,
  type SnackbarHostRef,
  Surface,
  Text,
} from "@expo/ui/jetpack-compose";
import {
  align,
  fillMaxWidth,
  padding,
} from "@expo/ui/jetpack-compose/modifiers";
import { observable } from "@legendapp/state";
import { useValue } from "@legendapp/state/react";
import type { ReactNode } from "react";
import { AccessibilityInfo } from "react-native";
import { SafeAreaView as SafeAreaViewBase } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";
import { LinearWavyProgressIndicator } from "@/components/native/jetpack-compose/linear-wavy-progress-indicator";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { Host } from "../host";
import type { ShowProgressToast, ShowToast, Toast } from "./toast";
import { toastInset$ } from "./utils";

const SafeAreaView = withUniwind(SafeAreaViewBase);
// M3's snackbar: extra-small corners.
const SNACKBAR_SHAPE = Shape.RoundedCorner({
  cornerRadii: { topStart: 4, topEnd: 4, bottomStart: 4, bottomEnd: 4 },
});

// M3's snackbar motion, so the bar and the outcome match.
const ENTER = EnterTransition.fadeIn().plus(
  EnterTransition.scaleIn({ initialScale: 0.8 }),
);
const EXIT = ExitTransition.fadeOut();
// Only if the Host never reports the bar gone (a new run took it back).
const EXIT_FALLBACK_MS = 1000;

// One running toast: SnackbarHost can't change or close a snackbar it shows.
const running$ = observable<{
  label?: string;
  value?: number;
  visible: boolean;
}>({ visible: false });
let owner: object | null = null;

// The outcome waits until Compose has removed the bar: started on a timer, it
// scaled in while the bar's fade (a spring with a long tail) still showed.
const afterExit: (() => void)[] = [];
const runAfterExit = () => {
  for (const run of afterExit.splice(0)) run();
};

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
      <Host
        matchContents={{ vertical: true }}
        className="w-full"
        // The content's own size: the Host's RN layout keeps its last height.
        onLayoutContent={(event) => {
          if (event.nativeEvent.height === 0) runAfterExit();
        }}
      >
        <Box
          contentAlignment="bottomCenter"
          modifiers={[align("bottomCenter"), fillMaxWidth()]}
        >
          <SnackbarHost
            ref={(ref) => {
              host = ref;
            }}
          />
          <RunningToast />
        </Box>
      </Host>
    </SafeAreaView>
  );
}

function RunningToast() {
  const visible = useValue(running$.visible);
  const label = useValue(running$.label);
  const value = useValue(running$.value);
  const m3 = useThemeM3Colors();
  return (
    <AnimatedVisibility
      visible={visible}
      enterTransition={ENTER}
      exitTransition={EXIT}
    >
      {label != null && (
        <Surface
          color={m3.inverseSurface}
          contentColor={m3.inverseOnSurface}
          shape={SNACKBAR_SHAPE}
          shadowElevation={6}
          modifiers={[padding(12, 12, 12, 12), fillMaxWidth()]}
        >
          <Column
            verticalArrangement={{ spacedBy: 12 }}
            modifiers={[padding(16, 14, 16, 14)]}
          >
            {/* The snackbar's font: the outcome keeps the typeface. */}
            <Text style={{ typography: "bodyMedium" }}>{label}</Text>
            {value != null && (
              <LinearWavyProgressIndicator
                progress={value}
                color={m3.inversePrimary}
                modifiers={[fillMaxWidth()]}
              />
            )}
          </Column>
        </Surface>
      )}
    </AnimatedVisibility>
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

const progress: ShowProgressToast = (label, { bar = true } = {}) => {
  const token = {};
  const clear = () => {
    if (owner !== token) return;
    owner = null;
    running$.visible.set(false);
  };
  owner = token;
  // The bar from the start, at 0: added at the first update, the toast grew.
  running$.set({ label, value: bar ? 0 : undefined, visible: true });
  // Compose text isn't a live region: TalkBack hears the start and the outcome.
  AccessibilityInfo.announceForAccessibility(label);
  return {
    update: (label, value) => {
      if (owner === token) running$.assign({ label, ...(bar && { value }) });
    },
    // A real snackbar once the bar is gone: crossfaded, the texts overlapped.
    done: (label, options) => {
      if (owner !== token) return show(label, options);
      clear();
      afterExit.push(() => show(label, options));
      setTimeout(runAfterExit, EXIT_FALLBACK_MS);
    },
    dismiss: clear,
  };
};

// M3 snackbars carry no severity color, so every variant is the same snackbar.
export const toast: Toast = Object.assign(show, {
  info: show,
  success: show,
  warning: show,
  error: show,
  progress,
});
