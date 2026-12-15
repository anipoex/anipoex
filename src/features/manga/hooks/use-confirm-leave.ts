import { useNavigation, usePreventRemove } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { BackHandler, Platform } from "react-native";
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
 * from its buttons, back and iOS's swipe; Android's swipe can't be refused.
 */
export function useConfirmLeave(confirm: LeaveConfirm | undefined) {
  const [asked, setAsked] = useState(NONE);
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const navigation = useNavigation();
  const asking = !!confirm && !leaving;
  // What the screen was doing when asked: Leave carries it on.
  const resume = useRef<() => void>(undefined);

  const ask = (leave: () => void) => {
    if (!confirm) return;
    resume.current = leave;
    setAsked(confirm);
    setOpen(true);
  };

  // On iOS native-stack turns this into `preventNativeDismiss`: the sheet
  // springs back from a swipe, as Mail's does. On Android a swipe the JS
  // refuses stays in the stack after the sheet is gone, so back asks instead.
  usePreventRemove(asking && Platform.OS !== "android", ({ data, repeat }) => {
    // A pop with no source is the app's own (a notification tap), not a slip.
    if (data.action.type === "POP" && !data.action.source) {
      setLeaving(true);
      repeat();
      return;
    }
    ask(repeat);
  });
  useEffect(() => {
    if (!asking || !confirm || Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      resume.current = () => navigation.goBack();
      setAsked(confirm);
      setOpen(true);
      return true;
    });
    return () => sub.remove();
  }, [asking, confirm, navigation]);

  return {
    /** The screen's own close (its button, web's sheet): asks, or leaves. */
    guard: (leave: () => void) => () =>
      // iOS's close asks when the screen's removal is refused.
      asking && Platform.OS !== "ios" ? ask(leave) : leave(),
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
