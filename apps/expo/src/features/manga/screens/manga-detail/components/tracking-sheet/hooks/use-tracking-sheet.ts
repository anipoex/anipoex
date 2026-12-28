import { useValue } from "@legendapp/state/react";
import { useEffect, useState } from "react";
import { toast } from "@/components/ui/toast";
import { localCatalog$ } from "@/features/local-catalog/state/local-catalog";
import { useCustomLists } from "@/features/manga/hooks/use-manga-list-counts";
import type { MangaTracking } from "@/features/manga/hooks/use-tracking-entry";
import { queueEdit, queueRemoval } from "@/features/manga/state/queue-entry";
import { saveEntry } from "@/features/manga/state/save-entry";
import { localCatalog, NO_CATALOG } from "@/features/manga/utils/catalog";
import { accountName } from "@/features/manga/utils/custom-lists";
import { enabledLists } from "@/features/manga/utils/enabled-lists";
import { cachedEntry, cachedTracking } from "@/features/manga/utils/file-entry";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import type { TrackingForm } from "@/features/manga/utils/tracking-form";
import {
  toSaveVariables,
  toTrackingForm,
} from "@/features/manga/utils/tracking-form";
import { leaves, removalNote } from "@/features/trackers/state/sends";
import { cache } from "@/graphql/client";
import { session$ } from "@/state/session";
import { announce } from "@/utils/announce";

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
  const canScore = useValue(session$.user)?.scoreFormat != null;
  const unsent = useValue(localCatalog$.dirty);
  const sites = useValue(() => (manga.key ? leaves(manga.key) : ""));
  // Said only after a save in this opening of the sheet.
  const [savedLocally, setSavedLocally] = useState(false);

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

  const commitLocal = (next: TrackingForm) =>
    localCatalog
      .saveProgress(
        manga.key,
        toSaveVariables(form, next, { mediaId: manga.id, entryId }),
      )
      .then(
        (entry) => {
          setSavedLocally(true);
          return entry?.status;
        },
        (error) => {
          if (error instanceof Error && error.message === NO_CATALOG)
            toast.error(NO_CATALOG);
          setForm((current) => (current === next ? form : current));
        },
      );

  const commitAnilist = async (next: TrackingForm) => {
    const { state, kept } = await saveEntry(manga.id, () =>
      queueEdit(manga.id, entryId, form, next),
    );
    if (state !== "refused") return kept?.kept.edits?.status;
    // Put back what AniList has, unless another field was confirmed since.
    const id = cachedEntry(cache, manga.id)?.id;
    const entry = id == null ? undefined : cachedTracking(cache, id);
    setForm((current) =>
      current === next ? toTrackingForm(entry, names) : current,
    );
  };

  /** Every field saves as it is confirmed, so there is no draft to discard. */
  const commit = async (next: TrackingForm) => {
    setForm(next);
    const status = await (manga.local ? commitLocal : commitAnilist)(next);
    // A new entry saved with no status gets AniList's default (Reading).
    if (status)
      setForm((current) => (current.status ? current : { ...current, status }));
  };

  /** Whether it left the list; a refused one comes back, with a toast. */
  const removeEntry = async () => {
    if (entryId == null) return false;
    if (!manga.local) {
      void saveEntry(manga.id, () => queueRemoval(manga.id, entryId));
      return true;
    }
    try {
      await localCatalog.remove(manga.key);
      return true;
    } catch {
      return false;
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
    canRemove: entryId != null,
    canScore,
    total: manga.chapters,
    /** Where a local manga's last save is; AniList's say nothing. */
    saved,
    removalNote: sites ? removalNote(sites) : undefined,
  };
}
