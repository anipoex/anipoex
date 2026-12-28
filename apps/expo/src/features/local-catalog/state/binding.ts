import { observable, observe } from "@legendapp/state";
import { requestSync, syncState$ } from "@/features/sync/state/engine";
import { github$ } from "@/features/sync/state/github";
import { network$ } from "@/state/network";
import { settings$ } from "@/state/settings";
import { type CatalogGist, findCatalogGists } from "../utils/gist";
import { localCatalog$, resetLocalCatalog } from "./local-catalog";

const gistId$ = settings$.localCatalog.gistId;

/** What the last look through the user's gists found, for Settings. */
export const catalogSearch$ = observable({
  looking: false,
  /** Undefined until a look lands. */
  found: undefined as CatalogGist[] | undefined,
  /** Why the last look failed. */
  error: undefined as string | undefined,
});

/** Reads and syncs `gist` from now on, on every device. */
export function bindCatalog(gist: CatalogGist) {
  gistId$.set(gist.id);
  localCatalog$.name.set(gist.description);
  void requestSync();
}

/** Forgets the device's copy; no device reads the gist until bound again. */
export function stopCatalog() {
  gistId$.set(null);
}

/**
 * Looks through the user's gists; binds the catalog when only one has it and
 * none was chosen meanwhile. Asked for, it also undoes a Stop using.
 */
export async function findCatalog(asked = false) {
  const token = github$.token.peek();
  if (!token || catalogSearch$.looking.peek()) return;
  if (asked && gistId$.peek() === null) gistId$.set(undefined);
  catalogSearch$.assign({ looking: true, error: undefined });
  try {
    const found = await findCatalogGists(token);
    // A disconnect meanwhile wins.
    if (github$.token.peek() !== token) return;
    catalogSearch$.found.set(found);
    if (found.length === 1 && gistId$.peek() === undefined)
      bindCatalog(found[0]);
  } catch (error) {
    catalogSearch$.error.set(
      error instanceof Error ? error.message : String(error),
    );
  } finally {
    catalogSearch$.looking.set(false);
  }
}

// After the first sync, so another device's choice (or Off) comes first; a
// look that failed offline runs again on reconnect.
observe(() => {
  if (!network$.online.get() || !github$.token.get()) return;
  if (!syncState$.targets.gist.lastSync.get()) return;
  if (gistId$.get() === undefined && !catalogSearch$.found.peek())
    void findCatalog();
});

// Another gist, or none, makes the device's copy someone else's.
gistId$.onChange(({ value, getPrevious }) => {
  if (getPrevious() != null && value !== getPrevious()) resetLocalCatalog();
});

github$.token.onChange(({ value }) => {
  if (value) return;
  resetLocalCatalog();
  catalogSearch$.assign({ found: undefined, error: undefined });
});
