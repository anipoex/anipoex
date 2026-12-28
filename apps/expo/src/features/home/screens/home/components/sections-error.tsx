import { useValue } from "@legendapp/state/react";
import { EmptyState } from "@/components/blocks/empty-state";
import { Dialog } from "@/components/ui/dialog";
import { useSignOut } from "@/features/auth/hooks/use-sign-out";
import { refreshViewer, viewer$ } from "@/features/auth/state/viewer";
import { retry, retrying$ } from "@/features/home/state/section-refresh";
import { network$ } from "@/state/network";
import { session$ } from "@/state/session";
import { announce } from "@/utils/announce";

export const TITLE = "Couldn't reach AniList";
export const OFFLINE = "You're offline.";
export const REFUSED = "Couldn't load your AniList profile";

/** AniList turned down the token: only a new sign-in can load the viewer. */
export const isRefused = () =>
  !session$.user.get() && viewer$.failed.get() === "refused";

/** A background backfill of a viewer Home already has isn't a retry. */
export const isRetrying = () =>
  retrying$.get() || (viewer$.loading.get() && !session$.user.get());
/** Where Home's AniList sections would be, when all failed or no viewer loaded. */
export function SectionsError({ onRetry }: { onRetry?: () => void }) {
  const offline = useValue(() => !network$.online.get());
  const busy = useValue(isRetrying);
  const refused = useValue(isRefused);
  const signOut = useSignOut();
  // A relabel isn't read aloud; only a focused Home can press it
  const tryAgain = () => {
    if (isRetrying()) return;
    announce("Trying again");
    onRetry?.();
    // With no viewer, Home asks for its sections once one loads
    if (session$.user.peek()) retry();
    else refreshViewer();
  };

  return (
    <>
      {refused ? (
        <EmptyState
          compact
          title={REFUSED}
          actions={[{ label: "Sign in again", onPress: signOut.start }]}
        />
      ) : (
        <EmptyState
          compact
          title={TITLE}
          description={offline ? OFFLINE : undefined}
          // Same button, new label: focus stays on it while the retry runs
          actions={[
            { label: busy ? "Trying again…" : "Try again", onPress: tryAgain },
          ]}
        />
      )}
      {/* Kept past the sign-out, which clears `refused` while it closes */}
      <Dialog {...signOut.dialog} />
    </>
  );
}
