import { timeAgo } from "@/utils/time-ago";

/** The `error` of an `added` save that waits for the user to pick a side. */
export const differs = (site: string) =>
  `Already on your ${site} list with other values`;

export interface RowFacts {
  /** The tracker's name. */
  site: string;
  /** In one of the user's lists. */
  tracked: boolean;
  linked: boolean;
  /** An account on this device; `token` is missing once its session ended. */
  user: boolean;
  token: boolean;
  /** A browser can't reach some sites, so it only shows the link. */
  canReach: boolean;
  /** A save waits, or was refused with `error`. */
  waiting: boolean;
  /** That save's request is out. */
  sending?: boolean;
  error?: string;
  sentAt?: number;
}

export type RowKind =
  | "unlinked"
  | "signed-out"
  | "expired"
  | "differs"
  | "failed"
  | "waiting"
  | "sending"
  | "sent"
  | "linked";

/** Red only when a save failed or can't go; amber waits for the user. */
export const ROW_TONE: Partial<Record<RowKind, "warning" | "destructive">> = {
  differs: "warning",
  expired: "destructive",
  failed: "destructive",
};

export interface RowState {
  kind: RowKind;
  text: string;
  /** What a screen reader says, when it isn't `text`. */
  spoken?: string;
}

/** What the tracking sheet says about a tracker; null shows no row. */
export function rowState(facts: RowFacts, now: number): RowState | null {
  const { linked, user, token, error, sentAt } = facts;
  if (!linked && !(facts.tracked && user && facts.canReach)) return null;
  if (!facts.canReach) return { kind: "linked", text: "Linked" };
  if (!user)
    return { kind: "signed-out", text: "Not signed in on this device" };
  if (!token) return { kind: "expired", text: "Sign in again" };
  if (!linked) return { kind: "unlinked", text: "Not linked" };
  if (facts.sending)
    return { kind: "sending", text: "Sending…", spoken: "sending" };
  if (error && error === differs(facts.site))
    return { kind: "differs", text: error };
  if (error) return { kind: "failed", text: `Not sent: ${error}` };
  if (facts.waiting) return { kind: "waiting", text: "Waiting to send" };
  if (!sentAt) return { kind: "linked", text: "Linked" };
  const { short, spoken } = timeAgo(sentAt / 1000, now);
  return { kind: "sent", text: `Sent ${short}`, spoken: `Sent ${spoken}` };
}
