import { observable } from "@legendapp/state";
import { toast } from "@/components/ui/toast";
import { cache } from "@/graphql/client";
import { MediaListStatus } from "@/graphql/types.generated";
import { localCatalog, UNDO_SKIPPED } from "../utils/catalog";
import { cachedEntry } from "../utils/file-entry";
import { editLocal } from "../utils/local-edit";
import type { MangaKey } from "../utils/manga-key";
import { setStatus, toTrackingForm } from "../utils/tracking-form";
import { pendingEntries$, queuedAdd, sendOf } from "./pending-entries";
import { discardPending, queueEdit, queueRemoval } from "./queue-entry";
import { saveEntry } from "./save-entry";

/** Manga being filed as Planning: hidden at once, before AniList answers. */
export const planningAdds$ = observable<Record<number, boolean>>({});

const BEFORE = toTrackingForm(null);
const AFTER = { ...BEFORE, status: MediaListStatus.Planning };

async function unfile(mediaId: number) {
  await sendOf(mediaId);
  const pending = pendingEntries$[mediaId].peek();
  // One with an entry is a later edit: the add itself was sent
  if (pending && !pending.entryId) return discardPending(mediaId);
  const entryId = cachedEntry(cache, mediaId)?.id;
  if (entryId != null)
    await saveEntry(mediaId, () => queueRemoval(mediaId, entryId));
}

/** Added offline, or on its way: tracked. */
export const isAdding = (id: number) =>
  !!planningAdds$[id].get() || queuedAdd(id);

/** A module function, so the toast's Undo still works with the card gone. */
export async function addToPlanning(mediaId: number) {
  if (planningAdds$[mediaId].peek()) return;
  planningAdds$[mediaId].set(true);
  const { state } = await saveEntry(mediaId, () =>
    queueEdit(mediaId, undefined, BEFORE, AFTER),
  );
  planningAdds$[mediaId].delete();
  if (state === "refused") return;
  toast("Added to Planning", {
    action: { label: "Undo", onAction: () => void unfile(mediaId) },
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
