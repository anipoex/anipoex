import { useValue } from "@legendapp/state/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { localCatalog$ } from "@/features/local-catalog/state/local-catalog";
import { useCustomLists } from "@/features/manga/hooks/use-manga-list-counts";
import { useSaveTracking } from "@/features/manga/hooks/use-save-tracking";
import type { MangaTracking } from "@/features/manga/hooks/use-tracking-entry";
import { queueEdit, queueRemoval } from "@/features/manga/state/queue-entry";
import { NO_CATALOG } from "@/features/manga/utils/catalog";
import { accountName } from "@/features/manga/utils/custom-lists";
import { enabledLists } from "@/features/manga/utils/enabled-lists";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import type { TrackingForm } from "@/features/manga/utils/tracking-form";
import {
  toSaveVariables,
  toTrackingForm,
} from "@/features/manga/utils/tracking-form";
import {
  REMOVAL_NOTE,
  removesSent,
} from "@/features/trackers/mangaupdates/state/sends";
import { isTransient } from "@/graphql/utils";
import { network$ } from "@/state/network";
import { session$ } from "@/state/session";
import { announce } from "@/utils/announce";
import { succeeded } from "@/utils/haptics";

/** The entry the tracking sheet edits, however the platform swaps its views. */
export function useTrackingSheet({
  isPresented,
  manga,
  tracking,
}: {
  isPresented: boolean;
  manga: MangaDetail;
  tracking: MangaTracking;
}) {
  const entryId = manga.mediaListEntry?.id;
  const anilistNames = useCustomLists({ cacheFirst: true })?.map(
    (list) => list.name,
  );
  // A local manga's lists in the account's spelling; one only the other app
  // keeps stays a choice too.
  const seed: MangaTracking =
    manga.local && anilistNames && tracking
      ? {
          ...tracking,
          customLists: Object.fromEntries(
            enabledLists(tracking.customLists).map((name) => [
              accountName(anilistNames, name) ?? name,
              true,
            ]),
          ),
        }
      : tracking;
  const names =
    manga.local && anilistNames
      ? [...new Set([...anilistNames, ...enabledLists(seed?.customLists)])]
      : anilistNames;
  const [form, setForm] = useState(() => toTrackingForm(seed, names));
  const { save, remove, removing } = useSaveTracking(manga.key);
  const canScore = useValue(session$.user)?.scoreFormat != null;
  const unsent = useValue(localCatalog$.dirty);
  const sent = useValue(() => !!manga.key && removesSent(manga.key));
  // Said only after a save in this opening of the sheet.
  const [savedLocally, setSavedLocally] = useState(false);
  // What a save that fails late is compared with
  const shown = useRef(form);
  useEffect(() => {
    shown.current = form;
  });

  // The sheet stays mounted while closed, so the form seeds on every open;
  // seeding once would outlive any refetch that moves the entry ahead.
  const [wasPresented, setWasPresented] = useState(isPresented);
  if (isPresented !== wasPresented) {
    setWasPresented(isPresented);
    setSavedLocally(false);
    if (isPresented) setForm(toTrackingForm(seed, names));
  }
  // Seeded before the names loaded, the form may hold a deleted list.
  const [hadNames, setHadNames] = useState(names != null);
  if (names != null && !hadNames) {
    setHadNames(true);
    setForm((current) => ({
      ...current,
      customLists: current.customLists.filter((name) => names.includes(name)),
    }));
  }

  /** Every field saves as it is confirmed, so there is no draft to discard. */
  const commit = (next: TrackingForm) => {
    setForm(next);
    // A local save lands on the device, online or not: it never queues.
    if (!manga.local && !network$.online.peek()) {
      queueEdit(manga.id, entryId, form, next);
      succeeded();
      return;
    }
    save(toSaveVariables(form, next, { mediaId: manga.id, entryId }), {
      queueOffline: true,
    }).then(
      (entry) => {
        if (manga.local) setSavedLocally(true);
        // A new entry saved with no status gets AniList's default (Reading).
        const status = entry?.status ?? undefined;
        setForm((current) =>
          current.status || !status ? current : { ...current, status },
        );
      },
      (error) => {
        if (error instanceof Error && error.message === NO_CATALOG)
          toast.error(NO_CATALOG);
        if (!manga.local && isTransient(error)) {
          queueEdit(manga.id, entryId, form, next, shown.current);
          succeeded();
          return;
        }
        // Put back what AniList has, unless another field was confirmed since.
        setForm((current) => (current === next ? form : current));
      },
    );
  };

  /** Whether the entry is gone; on a failure the error link toasts it. */
  const removeEntry = async () => {
    if (entryId == null) return false;
    if (!manga.local && !network$.online.peek()) {
      queueRemoval(manga.id, entryId);
      succeeded();
      return true;
    }
    try {
      await remove(entryId, { queueOffline: true });
      return true;
    } catch (error) {
      if (manga.local || !isTransient(error)) return false;
      queueRemoval(manga.id, entryId);
      succeeded();
      return true;
    }
  };

  const saved = savedLocally
    ? unsent
      ? "Saved on this device"
      : "Sent to your catalog"
    : undefined;
  // Only while open: the sheet stays mounted, and a sync lands after it shuts.
  useEffect(() => {
    if (saved && isPresented) announce(saved);
  }, [saved, isPresented]);

  return {
    form,
    commit,
    removeEntry,
    removing,
    canRemove: entryId != null,
    canScore,
    total: manga.chapters,
    /** Where a local manga's last save is; AniList's say nothing. */
    saved,
    removalNote: sent ? REMOVAL_NOTE : undefined,
  };
}
