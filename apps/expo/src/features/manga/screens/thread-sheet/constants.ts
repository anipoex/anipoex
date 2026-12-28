import type { LeaveConfirm } from "@/features/manga/hooks/use-confirm-leave";

export const POLL_MS = 60_000;
/** No paging or unfolding for this long stops the poll: 5 minutes. */
export const POLL_IDLE_MS = 300_000;

/** Points (dp) a reply sits right of its parent. */
export const INDENT = 36;
export const ROOT_AVATAR = 32;
export const REPLY_AVATAR = 24;
/** Space above a row's avatar. */
export const ROW_TOP = 10;
export const LINE = 2;

/** Where the line of replies at `level` runs: under that level's avatar. */
export const lineX = (level: number) =>
  level === 0 ? ROOT_AVATAR / 2 : level * INDENT + REPLY_AVATAR / 2;

/** Where a reply's elbow meets its avatar. */
export const ELBOW_Y = ROW_TOP + REPLY_AVATAR / 2;

/** Height of an image's thumbnail; a tap opens it whole. */
export const THUMB_HEIGHT = 140;

/** Taps on a like wait this long before one is sent. */
export const LIKE_DELAY_MS = 800;

export const STILL_SENDING: LeaveConfirm = {
  title: "Your comment is still sending",
  description: "If you leave and it fails, what you wrote is lost.",
  confirmLabel: "Leave",
  cancelLabel: "Stay",
};

export const STILL_DELETING: LeaveConfirm = {
  title: "The thread is still being deleted",
  description: "If you leave, Discussions may show it until it refreshes.",
  confirmLabel: "Leave",
  cancelLabel: "Stay",
};

export const STILL_DELETING_COMMENT: LeaveConfirm = {
  title: "Your comment is still being deleted",
  description: "If you leave and it fails, the comment stays.",
  confirmLabel: "Leave",
  cancelLabel: "Stay",
};

export const DISCARD: LeaveConfirm = {
  title: "Discard this comment?",
  confirmLabel: "Discard",
  cancelLabel: "Keep editing",
  destructive: true,
};
