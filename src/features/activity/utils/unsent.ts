import { router } from "expo-router";
import { type IconName, Icons } from "@/components/ui/icon";
import { trackHref } from "@/features/local-catalog/utils/add-href";
import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { mangaupdatesAccount$ } from "@/features/trackers/mangaupdates/state/account";
import { sends$ } from "@/features/trackers/mangaupdates/state/sends";
import { DIFFERS } from "@/features/trackers/mangaupdates/utils/row-state";
import { openAccount } from "@/features/trackers/utils/open-account";
import { retryUnsent } from "./actions";
import { sendItem } from "./to-send";

const SIGN_IN = "Sign in to MangaUpdates again";

/** Why a change wasn't sent, naming the site when it isn't AniList. Tracked. */
export function unsentError(id: string) {
  const { key, mangaupdates } = sendItem(id);
  if (!key) return "";
  if (!mangaupdates) return pendingEntries$[key].error.get() ?? "";
  if (!mangaupdatesAccount$.token.get()) return SIGN_IN;
  const error = sends$[key].error.get() ?? "";
  return error.includes("MangaUpdates") ? error : `MangaUpdates: ${error}`;
}

export interface UnsentAction {
  label: string;
  icon: IconName;
  onPress: () => void;
}

/** What gets it sent: a retry, unless the user has something to do first. */
export function unsentAction(id: string, error: string): UnsentAction {
  const { key } = sendItem(id);
  if (error === SIGN_IN)
    return { label: "Sign in", icon: Icons.person, onPress: openAccount };
  if (error === DIFFERS && key)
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
