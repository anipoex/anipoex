import { useValue } from "@legendapp/state/react";
import { hasSource, installed$, installedLoaded$ } from "@/features/extensions";
import { matching$, source$ } from "../state/source";
import type { MangaKey } from "../utils/manga-key";
import { readMatch } from "../utils/source-match";

/** The manga's matched source, and whether its match is still searching. */
export function useSourceMatch(key: MangaKey | null) {
  const stored = readMatch(useValue(() => key && source$[key].get()));
  const installed = useValue(installed$);
  const loaded = useValue(installedLoaded$);
  const searching = useValue(() => !!key && !!matching$[key].get());
  // Waits for the installed list, then drops if the extension was uninstalled.
  const match =
    stored && loaded && hasSource(installed, stored.sourceId)
      ? stored
      : undefined;
  return { match, matching: searching || (!!stored && !loaded) };
}
