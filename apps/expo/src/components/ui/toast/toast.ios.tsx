import { Button, HStack, ProgressView, VStack } from "@expo/ui/swift-ui";
import {
  Animation,
  animation,
  buttonStyle,
  type Color,
  foregroundStyle,
  frame,
  glassEffect,
  labelStyle,
  lineLimit,
  offset,
  opacity,
  padding,
  scaleEffect,
} from "@expo/ui/swift-ui/modifiers";
import { observable } from "@legendapp/state";
import { Computed, useValue } from "@legendapp/state/react";
import { usePathname } from "expo-router";
import {
  toast as panelToast,
  ToastViewport,
} from "panelui-native/components/toast";
import { PortalHost, PortalProvider } from "panelui-native/primitives/portal";
import { type ReactNode, useEffect } from "react";
import { AccessibilityInfo, useWindowDimensions } from "react-native";
import {
  SafeAreaInsetsContext,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { Text, useFont } from "@/components/native/swift-ui/text";
import { useThemeColor } from "@/hooks/use-theme-color";
import { Host } from "../host";
import { Icon, Icons, sfSymbol } from "../icon";
import { ACTION_TOAST_MS } from "./constants";
import type {
  ShowProgressToast,
  ShowToast,
  ShowToastOptions,
  ShowToastVariant,
  Toast,
  ToastVariant,
} from "./toast";
import { screenReaderOn } from "./utils";

// A native sheet covers the root view: while one hosts, the root's host hides.
const sheetHosts$ = observable(0);
// PanelUI's toast life and exit, which the SwiftUI exit below copies.
const TOAST_MS = 4000;
const EXIT_MS = 240;
// iOS 26's navigation bar under the status bar, measured on an iPhone.
// shortcut: an iPad's or a landscape bar is shorter; read it if one needs it.
const NAV_BAR_HEIGHT = 54;
// Screens whose bar holds no button where the toast sits: Home, Settings.
// shortcut: the reader's bar has buttons while shown; it's hidden mostly.
const BARE = /^\/(settings)?$|\/reader$/;

// Its viewport sits at the root; its host may be in a sheet.
export function ToastProvider({ children }: { children: ReactNode }) {
  return <PortalProvider>{children}</PortalProvider>;
}

// The viewport never unmounts: its cleanup pauses every toast's timer.
export function ToastHost() {
  return (
    <>
      <ToastViewport />
      <RootPortalHost />
    </>
  );
}

/** Below the bar's buttons: over them, the bar took the taps meant for Undo. */
function RootPortalHost() {
  const covered = useValue(() => sheetHosts$.get() > 0);
  const insets = useSafeAreaInsets();
  const bar = BARE.test(usePathname()) ? 0 : NAV_BAR_HEIGHT;
  return (
    <SafeAreaInsetsContext.Provider
      value={{ ...insets, top: insets.top + bar }}
    >
      {!covered && <PortalHost />}
    </SafeAreaInsetsContext.Provider>
  );
}

// shortcut: one sheet hosts at a time; nested ones show each toast twice.
export function SheetToastHost() {
  const insets = useSafeAreaInsets();
  useEffect(() => {
    sheetHosts$.set((count) => count + 1);
    return () => sheetHosts$.set((count) => count - 1);
  }, []);
  return (
    // The top inset doesn't reach the sheet: the toast sits at its top.
    <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>
      <PortalHost />
    </SafeAreaInsetsContext.Provider>
  );
}

interface ToastContentProps extends Omit<ShowToastOptions, "variant"> {
  label: string;
  variant?: ToastVariant;
  /** A bar under the label, 0 to 1. */
  value?: number;
  /** Plays the exit: SwiftUI fades and lifts it out. */
  leaving?: boolean;
  /** A Close button: with VoiceOver on, an action toast has no timer. */
  closable?: boolean;
  hide: () => void;
}

function ToastContent({
  label,
  variant = "default",
  action,
  value,
  leaving = false,
  closable = false,
  hide,
}: ToastContentProps) {
  const buttonFont = useFont("body", "medium");
  // Accessibility sizes: the message wraps in full and the buttons go below.
  const large = useWindowDimensions().fontScale >= 1.5;
  const { left, right } = useSafeAreaInsets();

  const [
    muted,
    info,
    infoSoft,
    infoForeground,
    success,
    successSoft,
    successForeground,
    warning,
    warningSoft,
    warningForeground,
    destructive,
    destructiveSoft,
    destructiveForeground,
  ] = useThemeColor([
    "muted",
    "info",
    "info-soft",
    "info-foreground",
    "success",
    "success-soft",
    "success-foreground",
    "warning",
    "warning-soft",
    "warning-foreground",
    "destructive",
    "destructive-soft",
    "destructive-foreground",
  ]);

  const tints: Partial<Record<ToastVariant, Color>> = {
    info: infoSoft,
    success: successSoft,
    warning: warningSoft,
    error: destructiveSoft,
  };

  const foregrounds: Partial<Record<ToastVariant, Color>> = {
    info: infoForeground,
    success: successForeground,
    warning: warningForeground,
    error: destructiveForeground,
  };

  const icons: Partial<Record<ToastVariant, React.ReactNode>> = {
    info: <Icon name={Icons.info} color={info} />,
    success: <Icon name={Icons.checkCircle} color={success} />,
    warning: <Icon name={Icons.warning} color={warning} />,
    error: <Icon name={Icons.error} color={destructive} />,
    progress: <ProgressView />,
  };

  const buttons = (action || closable) && (
    <>
      {action && (
        <Button
          label={action.label}
          onPress={() => {
            hide();
            action.onAction();
          }}
          modifiers={[
            buttonStyle("glass"),
            buttonFont,
            foregroundStyle("primary"),
          ]}
        />
      )}
      {closable && (
        <Button
          label="Close"
          systemImage={sfSymbol(Icons.close)}
          onPress={hide}
          modifiers={[buttonStyle("glass"), labelStyle("iconOnly")]}
        />
      )}
    </>
  );

  return (
    <Host
      matchContents={{ vertical: true }}
      ignoreSafeArea="all"
      className="w-full"
    >
      <VStack
        alignment="leading"
        spacing={12}
        modifiers={[
          padding({ horizontal: 16, vertical: 12 }),
          glassEffect({
            glass: {
              variant: "regular",
              interactive: true,
              tint: tints[variant] ?? muted,
            },
            shape: "roundedRectangle",
            cornerRadius: 24,
          }),
          opacity(leaving ? 0 : 1),
          offset({ y: leaving ? -16 : 0 }),
          scaleEffect(leaving ? 0.97 : 1),
          animation(Animation.easeOut({ duration: EXIT_MS / 1000 }), leaving),
          // The Host ignores the safe area: keep the sides off the notch.
          padding({ leading: left, trailing: right }),
        ]}
      >
        <HStack spacing={12}>
          {icons[variant]}
          <VStack alignment="leading" spacing={8}>
            <Text
              modifiers={[
                ...(large ? [] : [lineLimit(3)]),
                frame({ maxWidth: Infinity, alignment: "leading" }),
                ...(foregrounds[variant]
                  ? [foregroundStyle(foregrounds[variant])]
                  : []),
              ]}
            >
              {label}
            </Text>
            {value != null && (
              <ProgressView
                value={value}
                modifiers={[animation(Animation.default, value)]}
              />
            )}
          </VStack>
          {!large && buttons}
        </HStack>
        {large && buttons && <HStack spacing={12}>{buttons}</HStack>}
      </VStack>
    </Host>
  );
}

/** Shows a toast, returns its close. An unmounted Host empties at once, so the
 * content leaves in SwiftUI first, then PanelUI removes it. */
function present(
  render: (props: { leaving: boolean; hide: () => void }) => ReactNode,
  ms: number,
) {
  const leaving$ = observable(false);
  let id = "";
  const leave = () => {
    if (leaving$.peek()) return;
    leaving$.set(true);
    setTimeout(() => panelToast.hide(id), EXIT_MS);
  };
  id = panelToast.show({
    placement: "top",
    // Our own timer: PanelUI's pauses while its viewport is off screen.
    duration: 0,
    // A Host slid in keeps its mid-slide spot for VoiceOver: frames sat above.
    // shortcut: Voice Control and Switch Control read frames too; RN can't tell.
    // shortcut: a stacked toast moved to the front keeps frames ~10pt low.
    reduceMotion: screenReaderOn(),
    component: () => (
      <Computed>
        {() => render({ leaving: leaving$.get(), hide: leave })}
      </Computed>
    ),
  });
  if (ms) setTimeout(leave, ms);
  return leave;
}

/** Shows a transient message — `toast.error` and friends pick the variant. */
const show: ShowToast = (label, options) => {
  const action = options?.action;
  // Not a live region: VoiceOver hears it only announced.
  AccessibilityInfo.announceForAccessibility(
    action
      ? `${/[.!?]$/.test(label) ? label : `${label}.`} ${action.label} button.`
      : label,
  );
  const closable = !!action && screenReaderOn();
  present(
    (props) => (
      <ToastContent {...options} {...props} label={label} closable={closable} />
    ),
    closable ? 0 : action ? ACTION_TOAST_MS : TOAST_MS,
  );
};

const progress: ShowProgressToast = (label, { bar = true } = {}) => {
  // The bar from the start, at 0: added at the first update, the toast grew.
  const state$ = observable<{ label: string; value?: number }>({
    label,
    value: bar ? 0 : undefined,
  });
  AccessibilityInfo.announceForAccessibility(label);
  const leave = present(
    (props) => <ToastContent {...state$.get()} {...props} variant="progress" />,
    0,
  );
  return {
    update: (label, value) => state$.assign({ label, ...(bar && { value }) }),
    // A new toast, not this one changed: each plays its own exit and entry.
    done: (label, options) => {
      leave();
      show(label, options);
    },
    dismiss: leave,
  };
};

function variant(variant: Exclude<ToastVariant, "progress">): ShowToastVariant {
  return (label, options) => show(label, { ...options, variant });
}

export const toast: Toast = Object.assign(show, {
  info: variant("info"),
  success: variant("success"),
  warning: variant("warning"),
  error: variant("error"),
  progress,
});
