import type { SendStatus, Target } from "../../hooks/use-thread-writing";

/** AniList takes up to 12,000 characters. */
export const MAX_LENGTH = 12_000;

/** The field's words for its target and state. */
export function fieldCopy(target: Target, status: SendStatus, online: boolean) {
  const bar =
    target.kind === "reply"
      ? `Replying to ${target.name}`
      : target.kind === "edit"
        ? "Editing your comment"
        : undefined;
  return {
    bar,
    cancel: target.kind === "edit" ? "Cancel editing" : "Cancel reply",
    placeholder:
      target.kind === "reply"
        ? `Reply to ${target.name}`
        : target.kind === "edit"
          ? "Edit your comment"
          : "Add a comment",
    send: target.kind === "edit" ? "Save" : "Send",
    status: !online
      ? "You're offline. You can send once you're back."
      : status === "sending"
        ? "Sending…"
        : status === "failed"
          ? "Not sent."
          : undefined,
  };
}
