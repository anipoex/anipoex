import { usePreventRemove } from "expo-router";
import { useRef, useState } from "react";
import { Platform } from "react-native";
import type { DialogProps } from "@/components/ui/dialog";

/** What leaving would lose, as the dialog asks it. */
export interface LeaveConfirm {
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel: string;
  /** Only when leaving throws something away; a write in flight goes on. */
  destructive?: boolean;
}

// Labels key the dialog's buttons, so even the unseen first copy needs two.
const NONE: LeaveConfirm = {
  title: "",
  confirmLabel: "Leave",
  cancelLabel: "Stay",
};

/**
 * Asks before a sheet goes while `confirm` is set (a draft, a write in flight),
 * from its buttons, back and a swipe down.
 */
export function useConfirmLeave(confirm: LeaveConfirm | undefined) {
  const [asked, setAsked] = useState(NONE);
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const asking = !!confirm && !leaving;
  // What the screen was doing when asked: Leave carries it on.
  const resume = useRef<() => void>(undefined);

  const ask = (leave: () => void) => {
    if (!confirm) return;
    resume.current = leave;
    setAsked(confirm);
    setOpen(true);
  };

  // native-stack turns this into `preventNativeDismiss`: the sheet springs
  // back from a swipe, as Mail's does (Android through our screens patch).
  usePreventRemove(asking, ({ data, repeat }) => {
    // A pop with no source is the app's own (a notification tap), not a slip.
    if (data.action.type === "POP" && !data.action.source) {
      setLeaving(true);
      repeat();
      return;
    }
    ask(repeat);
  });

  return {
    /** The screen's own close (its button, web's sheet): asks, or leaves. */
    guard: (leave: () => void) => () =>
      // A native close asks when the screen's removal is refused.
      asking && Platform.OS === "web" ? ask(leave) : leave(),
    /** Lets the screen go without asking, as a post that opens its thread. */
    release: () => setLeaving(true),
    dialog: {
      title: asked.title,
      description: asked.description,
      confirmLabel: asked.confirmLabel,
      cancelLabel: asked.cancelLabel,
      role: asked.destructive ? "destructive" : undefined,
      // An action sheet anchors on its trigger, which here has no place.
      alert: true,
      open,
      onOpenChange: setOpen,
      onConfirm: () => {
        setLeaving(true);
        resume.current?.();
      },
    } satisfies DialogProps,
  };
}
