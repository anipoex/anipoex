import { useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import type { ProgressEntry } from "@/features/local-catalog/utils/files";
import { useLocalTracking } from "@/features/manga/hooks/use-local-tracking";
import { useTrackingEntry } from "@/features/manga/hooks/use-tracking-entry";
import type { Kept } from "@/features/manga/state/pending-entries";
import { queueEdit, queueProgress } from "@/features/manga/state/queue-entry";
import {
  dropPosition,
  type ReadingPosition,
  restorePosition,
} from "@/features/manga/state/reading-positions";
import { saveEntry, undoReading } from "@/features/manga/state/save-entry";
import { localCatalog, UNDO_SKIPPED } from "@/features/manga/utils/catalog";
import type { MangaKey } from "@/features/manga/utils/manga-key";
import {
  type ReadingSave,
  readingSave,
} from "@/features/manga/utils/reading-save";
import type { Chapter } from "@/features/manga/utils/to-chapters";
import { toSaveVariables } from "@/features/manga/utils/tracking-form";
import { isNetworkError } from "@/graphql/utils";
import { markOfflineAnnounced, network$ } from "@/state/network";
import type { ChapterEndProps } from "../components/chapter-end";

interface Notice {
  chapterId: string;
  state: "saving" | "saved" | "confirm";
  result: ReadingSave;
  /** A local manga's record before and after the save, for Undo. */
  local?: { before: ProgressEntry | undefined; after?: ProgressEntry };
  /** Set when the save was kept on the device: Undo restores that, not AniList. */
  kept?: Kept;
  /** The reading position the save removed, which Undo puts back. */
  position?: ReadingPosition;
}

const NONE: ChapterEndProps["save"] = { state: "none", changes: [] };

const OFFLINE = "Progress saved on this device. It'll send when you're online.";
const LATER = "AniList didn't take it now. Progress saved on this device.";

/** Says why a save was kept on the device, with no `error` in a rate limit's wait. */
function announceKept(error: unknown) {
  if (!isNetworkError(error)) return toast(LATER);
  markOfflineAnnounced();
  toast(OFFLINE);
}

/**
 * Saves progress at a chapter's end with the tracking sheet's rules, once per
 * chapter per reader session: to AniList, or a local manga's to the device.
 */
export function useReadingProgress(
  /** Undefined until it loads, or for a manga AniList doesn't hold. */
  manga:
    | {
        id: number;
        /** A local manga: its progress goes to the device's catalog copy. */
        local?: boolean;
        chapters?: number | null;
        mediaListEntry?: { id?: number } | null;
      }
    | undefined,
  /** The chapter on screen: a notice from another chapter is not shown. */
  chapterId: string | undefined,
  /** The route's manga, whose reading position this keeps. */
  key: MangaKey | null,
) {
  const local = !!manga?.local;
  const anilist = local ? undefined : manga;
  const entryId = anilist?.mediaListEntry?.id;
  const cached = useTrackingEntry(entryId);
  // Not on a list without a status, but its progress and score stay.
  const localEntry = useLocalTracking(local ? key : null);
  const entry = local ? localEntry : cached;
  const [notice, setNotice] = useState<Notice>();
  // A closing fold's buttons still take taps, with the notice they closed over.
  const live = useRef<Notice>(undefined);
  const show = (next?: Notice) => {
    live.current = next;
    setNotice(next);
  };
  const done = useRef(new Set<string>());
  const notNow = useRef(false);
  // A second tap lands before the re-render that hides or disables the button.
  const busy = useRef(false);

  // A write settles only the notice it started from: another chapter's may
  // have replaced it meanwhile.
  // A local save's record before and after it, so Undo keeps later changes.
  const snapshot = () =>
    local && key ? { local: { before: localCatalog.saved(key) } } : {};
  const wrote = (notice: Notice): Notice =>
    notice.local && key
      ? {
          ...notice,
          local: { ...notice.local, after: localCatalog.saved(key) },
        }
      : notice;

  const settle = (from: Notice, to?: Notice) => {
    if (live.current === from) show(to);
  };

  const saveLocal = async ({ before, after }: ReadingSave) => {
    if (!key) throw new Error("No manga to save");
    return localCatalog.saveProgress(
      key,
      toSaveVariables(before, after, { mediaId: manga?.id ?? 0, entryId }),
    );
  };

  /** `kept` only when it waits on the device: Undo restores that. */
  const saveAnilist = async (
    keep: () => Kept | undefined,
    keepRefused = false,
  ) => {
    // Offline already, the network notice says so.
    const online = network$.online.peek();
    const id = manga?.id ?? 0;
    const sent = await saveEntry(id, keep, { keepRefused });
    if (sent.state === "kept" && online) announceKept(sent.error);
    return { ...sent, kept: sent.state === "sent" ? undefined : sent.kept };
  };

  const reached = (chapter: Chapter) => {
    // Every list entry has a status: without one it hasn't loaded, and saving
    // would blank its fields.
    if (
      !manga ||
      done.current.has(chapter.id) ||
      (entryId != null && !entry?.status) ||
      (local && !entry)
    )
      return;
    done.current.add(chapter.id);
    const finish = () => (key ? dropPosition(key, chapter.id) : undefined);

    const result = readingSave(
      local || entryId != null ? entry : null,
      chapter.number,
      manga.chapters,
      new Date(),
    );
    // The chapter is read once its progress is saved, or when there's none to
    // save (a re-read, a manga not on the list): its position goes.
    if (!result?.changes.length) {
      finish();
      return;
    }

    if (!result.listed) {
      finish();
      if (!notNow.current)
        show({ chapterId: chapter.id, state: "confirm", result });
      return;
    }
    // Shown before the write lands, so leaving early never hides it.
    const saving: Notice = {
      chapterId: chapter.id,
      state: "saving",
      result,
      ...snapshot(),
    };
    show(saving);
    if (local) {
      saveLocal(result).then(
        () =>
          settle(saving, {
            ...wrote(saving),
            state: "saved",
            position: finish(),
          }),
        // Only a catalog not loaded yet fails one: there's no queue for it.
        () => settle(saving),
      );
      return;
    }
    // Refused, it waits in Activity as Not sent, with Retry.
    void saveAnilist(
      () => queueProgress(manga.id, entryId, result.after),
      true,
    ).then(({ kept }) =>
      settle(saving, { ...saving, state: "saved", kept, position: finish() }),
    );
  };

  const add = () => {
    if (
      !manga ||
      notice?.state !== "confirm" ||
      live.current !== notice ||
      busy.current
    )
      return;
    busy.current = true;
    const saving: Notice = {
      ...notice,
      state: "saving",
      ...snapshot(),
    };
    show(saving);
    const { result } = notice;
    (local
      ? saveLocal(result).then(() =>
          settle(saving, { ...wrote(saving), state: "saved" }),
        )
      : saveAnilist(() =>
          queueEdit(manga.id, undefined, result.before, result.after),
        ).then(({ state, kept }) =>
          settle(
            saving,
            state === "refused" ? notice : { ...saving, state: "saved", kept },
          ),
        )
    )
      .catch(() => settle(saving, notice))
      .finally(() => {
        busy.current = false;
      });
  };

  const undo = () => {
    if (
      !manga ||
      notice?.state !== "saved" ||
      live.current !== notice ||
      busy.current
    )
      return;
    const done = () => {
      if (notice.position && key) restorePosition(key, notice.position);
      settle(notice);
    };
    if (notice.local) {
      if (
        key &&
        notice.local.after &&
        !localCatalog.undo(key, notice.local.before, notice.local.after)
      )
        toast(UNDO_SKIPPED);
      done();
      return;
    }
    busy.current = true;
    undoReading(manga.id, notice.result, notice.kept)
      .then((undone) => {
        if (undone) done();
      })
      .finally(() => {
        busy.current = false;
      });
  };

  return {
    reached,
    /** Whether this chapter reached its end in this reader session. */
    finished: (id: string) => done.current.has(id),
    save:
      notice && notice.chapterId === chapterId
        ? {
            state: notice.state,
            changes: notice.result.changes,
            onDevice: local || !!notice.kept,
            local,
          }
        : NONE,
    undo,
    add,
    notNow: () => {
      if (live.current !== notice) return;
      notNow.current = true;
      show();
    },
  };
}
