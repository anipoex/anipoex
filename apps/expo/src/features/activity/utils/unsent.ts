import { router } from "expo-router";
import { type IconName, Icons } from "@/components/ui/icon";
import { trackHref } from "@/features/local-catalog/utils/add-href";
import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { accountOf } from "@/features/trackers/state/account";
import { sendsOf } from "@/features/trackers/state/sends";
import { openAccount } from "@/features/trackers/utils/open-account";
import { differs } from "@/features/trackers/utils/row-state";
import { retryUnsent } from "./actions";
import { sendItem } from "./to-send";

const signInAgain = (site: string) => `Sign in to ${site} again`;

/** Why a change wasn't sent, naming the site when it isn't AniList. Tracked. */
export function unsentError(id: string) {
  const { key, tracker } = sendItem(id);
  if (!key) return "";
  if (!tracker) return pendingEntries$[key].error.get() ?? "";
  if (!accountOf(tracker.id).token.get()) return signInAgain(tracker.name);
  const error = sendsOf(tracker.id)[key].error.get() ?? "";
  return error.includes(tracker.name) ? error : `${tracker.name}: ${error}`;
}

export interface UnsentAction {
  label: string;
  icon: IconName;
  onPress: () => void;
}

/** What gets it sent: a retry, unless the user has something to do first. */
export function unsentAction(id: string, error: string): UnsentAction {
  const { key, tracker } = sendItem(id);
  if (tracker && error === signInAgain(tracker.name))
    return { label: "Sign in", icon: Icons.person, onPress: openAccount };
  if (tracker && error === differs(tracker.name) && key)
    return {
      label: "Choose",
      icon: Icons.listEdit,
      onPress: () => router.navigate(trackHref(key)),
    };
  return {
    label: "Retry",
    icon: Icons.refresh,
    onPress: () => retryUnsent(id),
  };
}
