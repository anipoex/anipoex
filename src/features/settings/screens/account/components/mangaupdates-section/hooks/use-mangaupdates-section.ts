import { useValue } from "@legendapp/state/react";
import { useState } from "react";
import { signOutDialog } from "@/features/auth/utils/sign-out-dialog";
import { signOut } from "@/features/trackers/mangaupdates/sign-in";
import { mangaupdatesAccount$ } from "@/features/trackers/mangaupdates/state/account";
import { sends$ } from "@/features/trackers/mangaupdates/state/sends";
import { canReachMangaUpdates } from "@/features/trackers/mangaupdates/state/series";

/** The MangaUpdates account's row: what it says and what can be done. */
export function useMangaUpdatesSection() {
  const name = useValue(() => mangaupdatesAccount$.user.get()?.name);
  const token = useValue(() => !!mangaupdatesAccount$.token.get());
  const [open, setOpen] = useState(false);
  // Kept apart from `open` so the title holds while the dialog closes.
  const [count, setCount] = useState(0);
  const expired = !!name && !token;

  return {
    status: !canReachMangaUpdates
      ? "Sign in from the phone or desktop app"
      : expired
        ? `Sign in again as ${name} to send what waits`
        : name
          ? `Signed in as ${name}`
          : "Your saves can go to your list there too",
    expired,
    canSignIn: canReachMangaUpdates && !token,
    /** Signed in, or once was: there is something to sign out of. */
    canSignOut: !!name,
    signOut: () => {
      const waiting = Object.keys(sends$.peek()).length;
      if (!waiting) return signOut();
      setCount(waiting);
      setOpen(true);
    },
    dialog: {
      ...signOutDialog(count),
      open,
      onOpenChange: setOpen,
      onConfirm: () => signOut(),
    },
  };
}
