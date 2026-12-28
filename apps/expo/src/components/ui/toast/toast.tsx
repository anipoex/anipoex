import { useValue } from "@legendapp/state/react";
import { cn } from "panelui-native/utils/cn";
import { Button } from "panelui-web/button";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { type LayoutChangeEvent, View } from "react-native";
import { Toaster as Sonner, toast as sonner, type ToasterProps } from "sonner";
import { settings$ } from "@/state/settings";
import { Icon, Icons } from "../icon";
import { Loader } from "../loader";
import { Progress } from "../progress";
import { ACTION_TOAST_MS } from "./constants";

/** `progress` is work under way: a loader in the icon's place. */
export type ToastVariant =
  | "default"
  | "info"
  | "success"
  | "warning"
  | "error"
  | "progress";

export interface ShowToastOptions {
  /** `progress` comes only from `toast.progress`: it has no timeout. */
  variant?: Exclude<ToastVariant, "progress">;
  action?: {
    label: string;
    onAction: () => void;
  };
}

export type ShowToast = (label: string, options?: ShowToastOptions) => void;
/** A toast that follows a long task, then ends on its outcome. */
export interface ProgressToast {
  /** Its new text and the share done, 0 to 1. */
  update: (label: string, value: number) => void;
  /** Ends it in place on the outcome, which then leaves like any toast. */
  done: (label: string, options?: ShowToastOptions) => void;
  /** Closes it with nothing to say. */
  dismiss: () => void;
}

export interface ProgressToastOptions {
  /** `false` shows only the text, for a single step. */
  bar?: boolean;
  /**
   * Content under the label, which keeps itself up to date.
   * @platform web
   */
  detail?: ReactNode;
  /**
   * A button while it runs (Stop); the task's end closes the toast, not it.
   * @platform web
   */
  action?: { label: string; onAction: () => void };
}

/** A toast that runs until `done` or `dismiss`: the user can't close it. */
export type ShowProgressToast = (
  label: string,
  options?: ProgressToastOptions,
) => ProgressToast;

export type ShowToastVariant = (
  label: string,
  options?: Omit<ShowToastOptions, "variant">,
) => void;

const richColorsOf = (key: string, _token?: string) => {
  const token = _token ?? key;
  return {
    [`--${key}-bg`]: `color-mix(in oklab,var(--color-${token}) 10%,var(--color-popover))`,
    [`--${key}-bg-hover`]: `color-mix(in oklab,var(--color-${token}) 20%,var(--color-popover))`,
    [`--${key}-border`]: `color-mix(in oklab,var(--color-${token}) 14%,transparent)`,
    [`--${key}-border-hover`]: `color-mix(in oklab,var(--color-${token}) 24%,transparent)`,
    [`--${key}-text`]: `var(--color-${token}-foreground)`,
  };
};

/**
 * Wraps the app: the iOS toast's portal, so a sheet can host it.
 * @platform ios
 */
export const ToastProvider = ({ children }: { children: ReactNode }) =>
  children;

/**
 * Hosts the toasts inside a native sheet, which covers the root's host.
 * @platform ios
 */
export const SheetToastHost = () => null;

/**
 * Web: sonner, portaled to `<body>`: inside the app root it stacks under the
 * sheets' and dialogs' portals, which cover it and take its clicks.
 */
export function ToastHost({
  className,
  icons,
  style,
  toastOptions,
  ...props
}: ToasterProps) {
  const theme = useValue(settings$.theme.preference);
  if (typeof document === "undefined") return null;

  const offset: ToasterProps["offset"] = {
    // What floats at the foot (select mode's bar, the detail's Continue) sets
    // its room to clear itself.
    bottom:
      "var(--sheet-room, var(--toast-room, var(--select-bar-room, var(--spacing-gb))))",
    left: "var(--spacing-gx)",
    right: "var(--spacing-gx)",
  };

  return createPortal(
    <Sonner
      theme={theme}
      icons={{
        success: (
          <Icon name={Icons.checkCircle} size={16} className="text-success" />
        ),
        info: <Icon name={Icons.info} size={16} className="text-info" />,
        warning: (
          <Icon name={Icons.warning} size={16} className="text-warning" />
        ),
        error: (
          <Icon name={Icons.error} size={16} className="text-destructive" />
        ),
        close: <Icon name={Icons.close} size={12} color="inherit" />,
        loading: <Loader size="sm" />,
        ...icons,
      }}
      className={cn(
        "gutters",
        // Clears an open sheet's footer, and the reply field at one line (101px).
        "in-[body:has([data-sheet])]:[--sheet-room:--spacing(28)]",
        className,
      )}
      offset={offset}
      mobileOffset={offset}
      position="bottom-right"
      richColors
      closeButton
      style={
        {
          "--normal-bg": "var(--color-popover)",
          "--normal-bg-hover": "var(--color-accent)",
          "--normal-text": "var(--color-popover-foreground)",
          "--normal-border": "var(--color-border)",
          "--normal-border-hover": "var(--color-accent)",
          "--border-radius": "var(--radius-2xl)",
          ...richColorsOf("success"),
          ...richColorsOf("info"),
          ...richColorsOf("warning"),
          ...richColorsOf("error", "destructive"),
          fontFamily: "inherit",
          ...style,
        } as React.CSSProperties
      }
      toastOptions={{
        ...toastOptions,
        className: cn("group", toastOptions?.className),
        classNames: {
          ...toastOptions?.classNames,
          toast: cn(
            // `!` beats sonner's shadow and focus ring, so the ring is redrawn.
            "glass-chrome! shadow-lg focus-visible:ring-2 focus-visible:ring-black/20",
            "data-rich-colors:data-[type=success]:[--glass-tint:var(--success-bg)]!",
            "data-rich-colors:data-[type=info]:[--glass-tint:var(--info-bg)]!",
            "data-rich-colors:data-[type=warning]:[--glass-tint:var(--warning-bg)]!",
            "data-rich-colors:data-[type=error]:[--glass-tint:var(--error-bg)]!",
            toastOptions?.classNames?.toast,
          ),
          closeButton: cn(
            "shadow-sm",
            "active:not-disabled:scale-[0.97] motion-reduce:active:scale-100",
            "group-data-rich-colors:group-data-[type=success]:[--normal-bg-hover:var(--success-bg-hover)]",
            "group-data-rich-colors:group-data-[type=success]:[--normal-border-hover:var(--success-border-hover)]",
            "group-data-rich-colors:group-data-[type=info]:[--normal-bg-hover:var(--info-bg-hover)]",
            "group-data-rich-colors:group-data-[type=info]:[--normal-border-hover:var(--info-border-hover)]",
            "group-data-rich-colors:group-data-[type=warning]:[--normal-bg-hover:var(--warning-bg-hover)]",
            "group-data-rich-colors:group-data-[type=warning]:[--normal-border-hover:var(--warning-border-hover)]",
            "group-data-rich-colors:group-data-[type=error]:[--normal-bg-hover:var(--error-bg-hover)]",
            "group-data-rich-colors:group-data-[type=error]:[--normal-border-hover:var(--error-border-hover)]",
            toastOptions?.classNames?.closeButton,
          ),
        },
      }}
      {...props}
    />,
    document.body,
  );
}

/** Shows a transient message — `toast.error` and friends pick the variant. */
const show: ShowToast = (label, { variant = "default", action } = {}) => {
  const fn = variant === "default" ? sonner : sonner[variant];
  const id = fn(
    label,
    action
      ? {
          duration: ACTION_TOAST_MS,
          action: (
            <Button
              variant="secondary"
              onClick={() => {
                action.onAction();
                sonner.dismiss(id);
              }}
            >
              {action.label}
            </Button>
          ),
        }
      : undefined,
  );
};

const progress: ShowProgressToast = (
  label,
  { bar = true, detail, action } = {},
) => {
  let current = { label, value: 0 };
  let height = 0;
  // Sonner measures a toast only when its props change: a detail that grows
  // by itself spilled out of it, so a new height sends the toast again.
  const remeasure = ({ nativeEvent }: LayoutChangeEvent) => {
    if (nativeEvent.layout.height === height) return;
    height = nativeEvent.layout.height;
    send();
  };
  // The bar from the start, at 0: added at the first update, the toast grew.
  const describe = () =>
    detail || bar ? (
      <View className="gap-2" onLayout={remeasure}>
        {detail}
        {bar && <Progress value={current.value * 100} size="sm" />}
      </View>
    ) : undefined;
  // Sent again with each update: sonner resets a left-out `dismissible`.
  const options = {
    duration: Number.POSITIVE_INFINITY,
    dismissible: false,
    // A detail without the bar shows its own progress: the loader repeated it.
    icon: detail && !bar ? null : undefined,
    // Beside the title, so the detail gets the toast's whole width.
    action: action && (
      <Button
        variant="secondary"
        size="sm"
        className="absolute inset-e-3 top-4"
        onClick={action.onAction}
      >
        {action.label}
      </Button>
    ),
    // The title row is the button's height, so the detail starts below it.
    classNames: {
      content: "min-w-0 flex-1",
      title: action ? "pe-17 min-h-8 flex items-center" : undefined,
      description: action ? "mt-1.5" : undefined,
    },
  };
  const id = sonner.loading(label, { ...options, description: describe() });
  let closed = false;
  // Sonner makes a new toast of a dismissed id: a late send brought it back.
  const send = () => {
    if (closed) return;
    sonner.loading(current.label, { ...options, id, description: describe() });
  };
  const close = () => {
    closed = true;
    sonner.dismiss(id);
  };
  return {
    update: (label, value) => {
      current = { label, value };
      send();
    },
    // A new toast, not this one changed: each plays its own exit and entry.
    done: (label, options) => {
      close();
      show(label, options);
    },
    dismiss: close,
  };
};

function variant(variant: Exclude<ToastVariant, "progress">): ShowToastVariant {
  return (label, options) => show(label, { ...options, variant });
}

export const toast = Object.assign(show, {
  info: variant("info"),
  success: variant("success"),
  warning: variant("warning"),
  error: variant("error"),
  progress,
});

export type Toast = typeof toast;
