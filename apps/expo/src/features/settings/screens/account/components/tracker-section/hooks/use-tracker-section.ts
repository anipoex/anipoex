import { useValue } from "@legendapp/state/react";
import { useState } from "react";
import { signOutDialog } from "@/features/auth/utils/sign-out-dialog";
import { canReach } from "@/features/trackers/registry";
import { accountOf } from "@/features/trackers/state/account";
import { sendsOf } from "@/features/trackers/state/sends";
import { signOut } from "@/features/trackers/state/sign-in";
import type { Tracker } from "@/features/trackers/tracker";

/** A tracker's account row: what it says and what can be done. */
export function useTrackerSection(tracker: Tracker) {
  const { id } = tracker;
  const reachable = canReach(tracker);
  const name = useValue(() => accountOf(id).user.get()?.name);
  const token = useValue(() => !!accountOf(id).token.get());
  const [open, setOpen] = useState(false);
  // Kept apart from `open` so the title holds while the dialog closes.
  const [count, setCount] = useState(0);
  const expired = !!name && !token;

  return {
    status: !reachable
      ? "Sign in from the phone or desktop app"
      : expired
        ? `Sign in again as ${name} to send what waits`
        : name
          ? `Signed in as ${name}`
          : "Your saves can go to your list there too",
    expired,
    canSignIn: reachable && !token,
    /** Signed in, or once was: there is something to sign out of. */
    canSignOut: !!name,
    signOut: () => {
      const waiting = Object.keys(sendsOf(id).peek()).length;
      if (!waiting) return signOut(id);
      setCount(waiting);
      setOpen(true);
    },
    dialog: {
      ...signOutDialog(count),
      open,
      onOpenChange: setOpen,
      onConfirm: () => signOut(id),
    },
  };
}
