import { useValue } from "@legendapp/state/react";
import { Icons } from "@/components/ui/icon";
import type { MenuItem } from "@/components/ui/menu";
import {
  bindCatalog,
  catalogSearch$,
  findCatalog,
  stopCatalog,
} from "@/features/local-catalog/state/binding";
import { localCatalog$ } from "@/features/local-catalog/state/local-catalog";
import { github$ } from "@/features/sync/state/github";
import { settings$ } from "@/state/settings";
import { openExternal } from "@/utils/open-external";
import { timeAgo } from "@/utils/time-ago";

const ago = (ms: number) => timeAgo(ms / 1000).spoken;
const lookAgain = () => void findCatalog(true);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * The Local catalog row of every platform: its status line and actions.
 * Reads leaves: Legend changes objects in place, which the Compiler misses.
 */
export function useLocalCatalogSection() {
  const connected = useValue(() => !!github$.account.get());
  const gistId = useValue(settings$.localCatalog.gistId);
  const count = useValue(
    () => localCatalog$.docs.get()?.catalog.manga.length ?? 0,
  );
  const lastSync = useValue(localCatalog$.lastSync);
  const syncError = useValue(localCatalog$.error);
  const looking = useValue(catalogSearch$.looking);
  const found = useValue(catalogSearch$.found);
  const searchError = useValue(catalogSearch$.error);

  const look = { label: "Look again", onPress: lookAgain };
  let status: string;
  let failed = false;
  let menu: MenuItem[] | undefined;
  let picks: MenuItem[] | undefined;
  let action: typeof look | undefined;

  if (typeof gistId === "string") {
    // Offline isn't a failure to show: the next sync catches up.
    failed = !!syncError && syncError.kind !== "offline";
    status = failed
      ? (syncError?.message ?? "")
      : lastSync
        ? `${count} manga · synced ${ago(lastSync)}`
        : "Not synced yet";
    menu = [
      {
        label: "Open gist on GitHub",
        icon: Icons.openExternal,
        onPress: () => openExternal(`https://gist.github.com/${gistId}`),
      },
      {
        label: "Stop using",
        icon: Icons.offline,
        destructive: true,
        onPress: stopCatalog,
        onPressMode: "dialog",
        dialogConfig: {
          title: "Stop using this catalog gist?",
          description:
            "Its manga leave anipoex on every device. The gist stays on GitHub.",
          confirmLabel: "Stop using",
        },
      },
    ];
  } else if (looking) {
    status = "Looking through your gists…";
  } else if (searchError) {
    status = searchError;
    failed = true;
    action = look;
  } else if (gistId === null) {
    status = "Off";
    action = look;
  } else if (found && found.length > 1) {
    status = `${plural(found.length, "gist")} found · pick one`;
    picks = found.map((gist) => ({
      label: `${gist.description || "Untitled gist"}${gist.updatedAt ? ` · ${ago(gist.updatedAt)}` : ""}`,
      onPress: () => bindCatalog(gist.id),
    }));
  } else {
    status = "No catalog gist found";
    action = look;
  }

  return { visible: connected, status, failed, looking, menu, picks, action };
}
