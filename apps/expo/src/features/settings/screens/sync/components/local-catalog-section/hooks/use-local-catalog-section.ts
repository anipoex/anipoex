import { useValue } from "@legendapp/state/react";
import { Icons } from "@/components/ui/icon";
import type { MenuItem } from "@/components/ui/menu";
import {
  bindCatalog,
  catalogSearch$,
  findCatalog,
  stopCatalog,
} from "@/features/local-catalog/state/binding";
import {
  catalogReading$,
  localCatalog$,
  NEWER_FORMAT,
} from "@/features/local-catalog/state/local-catalog";
import { isLive } from "@/features/local-catalog/utils/files";
import { syncState$ } from "@/features/sync/state/engine";
import { github$ } from "@/features/sync/state/github";
import { network$ } from "@/state/network";
import { settings$ } from "@/state/settings";
import { openExternal } from "@/utils/open-external";
import { timeAgo } from "@/utils/time-ago";

const ago = (ms: number) => timeAgo(ms / 1000).spoken;
const lookAgain = () => void findCatalog(true);
const UNTITLED = "Untitled gist";
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * The Local catalog row of every platform: its status line and actions.
 * Reads leaves: Legend changes objects in place, which the Compiler misses.
 */
export function useLocalCatalogSection() {
  const connected = useValue(() => !!github$.account.get());
  const gistId = useValue(settings$.localCatalog.gistId);
  const count = useValue(
    () => localCatalog$.docs.get()?.catalog.manga.filter(isLive).length ?? 0,
  );
  const lastSync = useValue(localCatalog$.lastSync);
  const unsent = useValue(localCatalog$.dirty);
  const newer = useValue(() => localCatalog$.newer.get().length > 0);
  const syncError = useValue(localCatalog$.error);
  const looking = useValue(catalogSearch$.looking);
  const found = useValue(catalogSearch$.found);
  const searchError = useValue(catalogSearch$.error);
  const reading = useValue(catalogReading$);
  const name = useValue(localCatalog$.name);
  const online = useValue(network$.online);
  // Without a token nothing reads: a revoked sign-in shows in Sync above.
  // While GitHub asks to wait, no read runs either.
  const canRead =
    useValue(
      () =>
        !!github$.token.get() &&
        (localCatalog$.retryAt.get() ?? 0) <= Date.now(),
    ) && online;
  // The look waits for GitHub's first sync; one that failed shows above.
  const syncFailed = useValue(() => {
    const error = syncState$.targets.gist.error.get();
    return !!error && error.kind !== "offline";
  });

  const look = { label: "Look again", onPress: lookAgain };
  let title = "Catalog gist";
  let status: string;
  let failed = false;
  let busy = false;
  let menu: MenuItem[] | undefined;
  let picks: MenuItem[] | undefined;
  let action: typeof look | undefined;

  if (typeof gistId === "string") {
    // Unknown until the first read lands when another device chose it.
    if (name !== undefined) title = name || UNTITLED;
    // Offline isn't a failure to show: the next sync catches up.
    const errored = !!syncError && syncError.kind !== "offline";
    failed = errored || newer;
    // From the choice to the first read, the read is on its way.
    busy = reading || (!lastSync && !syncError && canRead);
    status = errored
      ? (syncError?.message ?? "")
      : newer
        ? NEWER_FORMAT
        : unsent
          ? `${count} manga · changes not sent yet`
          : lastSync
            ? `${count} manga · synced ${ago(lastSync)}`
            : busy
              ? "Reading the catalog…"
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
    busy = true;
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
      label: `${gist.description || UNTITLED}${gist.updatedAt ? ` · ${ago(gist.updatedAt)}` : ""}`,
      onPress: () => bindCatalog(gist),
    }));
  } else if (found) {
    status = "No catalog gist found";
    action = look;
  } else if (!canRead) {
    status = online ? "Not looked yet" : "Waiting for connection";
  } else if (syncFailed) {
    status = "Looks once GitHub syncs";
  } else {
    // Connected, before the first look: it starts after GitHub's first sync.
    status = "Looking through your gists…";
    busy = true;
  }

  return {
    visible: connected,
    title,
    status,
    failed,
    busy,
    menu,
    picks,
    action,
  };
}
