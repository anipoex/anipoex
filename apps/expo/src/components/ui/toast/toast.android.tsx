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
import {
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
} from "react";
import { AccessibilityInfo } from "react-native";
import { SafeAreaView as SafeAreaViewBase } from "react-native-safe-area-context";
import { withUniwind } from "uniwind";
import { animatedAlpha } from "@/components/native/jetpack-compose/animated-alpha";
import { LinearWavyProgressIndicator } from "@/components/native/jetpack-compose/linear-wavy-progress-indicator";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { Host } from "../host";
import type { ShowProgressToast, ShowToast, Toast } from "./toast";
import {
  screenReaderOn,
  setSnackbarHost,
  showSnackbar,
  toastInset$,
} from "./utils";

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
// M3's snackbar fade-out; AnimatedVisibility's spring exit took ~340 ms.
const FADE_OUT_MS = 75;

// One running toast: SnackbarHost can't change or close a snackbar it shows.
const running$ = observable<{
  label?: string;
  value?: number;
  visible: boolean;
  leaving: boolean;
}>({ visible: false, leaving: false });
let owner: object | null = null;

// The outcome shows once the bar has faded: crossfaded, the texts overlapped.
const afterFade: (() => void)[] = [];
const onFaded = (alpha: number) => {
  // The bar's mount reports alpha 1 too: an outcome queued by then waits.
  if (alpha !== 0) return;
  // Emptied, not just hidden: the exit kept the bar's height and the outcome
  // jumped down as it shrank.
  if (running$.leaving.peek())
    running$.assign({ visible: false, label: undefined, value: undefined });
  for (const run of afterFade.splice(0)) run();
};

export const ToastProvider = ({ children }: { children: ReactNode }) =>
  children;

// The open sheets, the top one last: each is a window over the root's host.
const sheets$ = observable<string[]>([]);

/** The house `BottomSheet` mounts it, over the top of its content. */
export function SheetToastHost() {
  const id = useId();
  const isTop = useValue(() => sheets$.get().at(-1) === id);
  useEffect(() => {
    sheets$.set((ids) => [...ids, id]);
    return () => sheets$.set((ids) => ids.filter((other) => other !== id));
  }, [id]);
  return isTop && <Snackbars edge="topCenter" />;
}

export function ToastHost() {
  const inset = useValue(toastInset$);
  const covered = useValue(() => sheets$.get().length > 0);
  return (
    <SafeAreaView
      pointerEvents="box-none"
      className="absolute inset-x-0"
      // Moved, not padded: a taller Host would take the bar's taps.
      style={{ bottom: inset }}
    >
      <Host matchContents={{ vertical: true }} className="w-full">
        {!covered && <Snackbars edge="bottomCenter" />}
      </Host>
    </SafeAreaView>
  );
}

function Snackbars({ edge }: { edge: "topCenter" | "bottomCenter" }) {
  const host = useRef<SnackbarHostRef>(null);
  // Layout: gone before Compose answers "dismissed" for the toasts it drops.
  useLayoutEffect(() => () => setSnackbarHost(null), []);
  return (
    <Box contentAlignment={edge} modifiers={[align(edge), fillMaxWidth()]}>
      <SnackbarHost
        ref={host}
        // Reports its mount: `showSnackbar` rejects until Compose has drawn it.
        modifiers={[animatedAlpha(1, 0, () => setSnackbarHost(host.current))]}
      />
      <RunningToast />
    </Box>
  );
}

function RunningToast() {
  const visible = useValue(running$.visible);
  const leaving = useValue(running$.leaving);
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
          modifiers={[
            padding(12, 12, 12, 12),
            fillMaxWidth(),
            animatedAlpha(leaving ? 0 : 1, FADE_OUT_MS, onFaded),
          ]}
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
  showSnackbar({
    message,
    actionLabel: options?.action?.label,
    withDismissAction: true,
    // Compose keeps an action snackbar until dismissed, queuing later ones
    // behind it. `long` is ACTION_TOAST_MS, the other platforms' timeout.
    duration: options?.action
      ? screenReaderOn()
        ? "indefinite"
        : "long"
      : "short",
    onAction: options?.action?.onAction,
  });
};

const progress: ShowProgressToast = (label, { bar = true } = {}) => {
  const token = {};
  const clear = () => {
    if (owner !== token) return;
    owner = null;
    running$.leaving.set(true);
  };
  owner = token;
  // The bar from the start, at 0: added at the first update, the toast grew.
  running$.set({
    label,
    value: bar ? 0 : undefined,
    visible: true,
    leaving: false,
  });
  // Compose text isn't a live region: TalkBack hears the start and the outcome.
  AccessibilityInfo.announceForAccessibility(label);
  return {
    update: (label, value) => {
      if (owner === token) running$.assign({ label, ...(bar && { value }) });
    },
    // The outcome is a real snackbar: Compose keeps its timer off screen.
    done: (label, options) => {
      if (owner !== token) return show(label, options);
      clear();
      afterFade.push(() => show(label, options));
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
