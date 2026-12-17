import { observable } from "@legendapp/state";
import { toast } from "@/components/ui/toast";
import { cache } from "@/graphql/client";
import { MediaListStatus } from "@/graphql/types.generated";
import { isTransient } from "@/graphql/utils";
import { network$ } from "@/state/network";
import { succeeded } from "@/utils/haptics";
import { MangaMediaFragmentDoc } from "../graphql/manga-fragments.generated";
import { localCatalog, UNDO_SKIPPED } from "../utils/catalog";
import { editLocal } from "../utils/local-edit";
import type { MangaKey } from "../utils/manga-key";
import { removeTracking, saveTracking } from "../utils/save-tracking";
import {
  setStatus,
  toSaveVariables,
  toTrackingForm,
} from "../utils/tracking-form";
import { pendingEntries$, queuedAdd } from "./pending-entries";
import { discardPending, queueEdit, queueRemoval } from "./queue-entry";

/** Manga being filed as Planning: hidden at once, before AniList answers. */
export const planningAdds$ = observable<Record<number, boolean>>({});

/** Where an add ended: AniList's entry, the offline queue, or nowhere. */
type Added = { entryId: number } | "queued" | null;

const BEFORE = toTrackingForm(null);
const AFTER = { ...BEFORE, status: MediaListStatus.Planning };

function queue(mediaId: number): Added {
  queueEdit(mediaId, undefined, BEFORE, AFTER);
  succeeded();
  return "queued";
}

async function file(mediaId: number): Promise<Added> {
  if (!network$.online.peek()) return queue(mediaId);
  try {
    const entry = await saveTracking(
      mediaId,
      toSaveVariables(BEFORE, AFTER, { mediaId }),
      { queueOffline: true },
    );
    return entry ? { entryId: entry.id } : null;
  } catch (error) {
    // Anything else the error link already toasts, and the card comes back.
    return isTransient(error) ? queue(mediaId) : null;
  }
}

async function unfile(mediaId: number, added: Added) {
  if (added === "queued") {
    if (pendingEntries$[mediaId].peek()) return discardPending(mediaId);
    // Sent while the toast was up: undone like an add made online.
    const entryId = cache.readFragment({
      fragment: MangaMediaFragmentDoc,
      fragmentName: "MangaMedia",
      id: `Media:${mediaId}`,
    })?.mediaListEntry?.id;
    if (entryId == null) return;
    added = { entryId };
  }
  if (!added) return;
  if (!network$.online.peek()) return queueRemoval(mediaId, added.entryId);
  try {
    await removeTracking(mediaId, added.entryId, { queueOffline: true });
  } catch (error) {
    if (isTransient(error)) queueRemoval(mediaId, added.entryId);
  }
}

/** Added offline, or on its way: tracked. */
export const isAdding = (id: number) =>
  !!planningAdds$[id].get() || queuedAdd(id);

/** A module function, so the toast's Undo still works with the card gone. */
export async function addToPlanning(mediaId: number) {
  if (planningAdds$[mediaId].peek()) return;
  planningAdds$[mediaId].set(true);
  const added = await file(mediaId);
  planningAdds$[mediaId].delete();
  if (!added) return;
  toast("Added to Planning", {
    action: { label: "Undo", onAction: () => void unfile(mediaId, added) },
  });
}

/** The card's Add to Planning; Undo takes back only what it changed. */
export async function addLocalToPlanning(key: MangaKey) {
  try {
    const before = localCatalog.saved(key);
    const added = await editLocal(key, (form, total) =>
      setStatus(form, MediaListStatus.Planning, total, new Date()),
    );
    const after = localCatalog.saved(key);
    if (!added || !after) return;
    toast("Added to Planning", {
      action: {
        label: "Undo",
        onAction: () => {
          if (!localCatalog.undo(key, before, after)) toast(UNDO_SKIPPED);
        },
      },
    });
  } catch {
    toast("Couldn't save on this device");
  }
}
