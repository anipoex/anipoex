import { useValue } from "@legendapp/state/react";
import { EmptyState } from "@/components/blocks/empty-state";
import { retry, retrying$ } from "@/features/home/state/section-refresh";
import { network$ } from "@/state/network";
import { announce } from "@/utils/announce";

export const TITLE = "Couldn't reach AniList";
export const OFFLINE = "You're offline.";

/** Where Home's AniList sections would be, when every one of them failed. */
export function SectionsError() {
  const offline = useValue(() => !network$.online.get());
  const busy = useValue(retrying$);
  // A relabel isn't read aloud; only a focused Home can press it
  const tryAgain = () => {
    announce("Trying again");
    retry();
  };

  return (
    <EmptyState
      compact
      title={TITLE}
      description={offline ? OFFLINE : undefined}
      // Same button, new label: focus stays on it while the retry runs
      actions={[
        { label: busy ? "Trying again…" : "Try again", onPress: tryAgain },
      ]}
    />
  );
}
