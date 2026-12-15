import type { LeaveConfirm } from "@/features/manga/hooks/use-confirm-leave";

export const DISCARD: LeaveConfirm = {
  title: "Discard this thread?",
  confirmLabel: "Discard",
  cancelLabel: "Keep editing",
  destructive: true,
};

export const STILL_POSTING: LeaveConfirm = {
  title: "Your thread is still posting",
  description: "If you leave and it fails, what you wrote is lost.",
  confirmLabel: "Leave",
  cancelLabel: "Stay",
};
