import { useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import { useSaveTracking } from "@/features/manga/hooks/use-save-tracking";
import { useTrackingEntry } from "@/features/manga/hooks/use-tracking-entry";
import type { Kept } from "@/features/manga/state/pending-entries";
import {
  queueEdit,
  queueProgress,
  undoKept,
} from "@/features/manga/state/queue-entry";
import {
  dropPosition,
  type ReadingPosition,
  restorePosition,
} from "@/features/manga/state/reading-positions";
import type { MangaKey } from "@/features/manga/utils/manga-key";
import {
  type ReadingSave,
  readingSave,
} from "@/features/manga/utils/reading-save";
import type { Chapter } from "@/features/manga/utils/to-chapters";
import { toSaveVariables } from "@/features/manga/utils/tracking-form";
import { isNetworkError, isTransient } from "@/graphql/utils";
import { markOfflineAnnounced, network$ } from "@/state/network";
import type { ChapterEndProps } from "../components/chapter-end";

interface Notice {
  chapterId: string;
  state: "saving" | "saved" | "confirm";
  result: ReadingSave;
  /** The entry "Add to list" created, which Undo deletes. */
  createdId?: number;
  /** Set when the save was kept on the device: Undo restores that, not AniList. */
  kept?: Kept;
  /** The reading position the save removed, which Undo puts back. */
  position?: ReadingPosition;
}

const NONE: ChapterEndProps["save"] = { state: "none", changes: [] };

const OFFLINE = "Progress saved on this device. It'll send when you're online.";
const LATER = "AniList didn't take it now. Progress saved on this device.";

/** Says why a save was kept on the device; a refused one the error link already toasted. */
function announceKept(error: unknown) {
  if (!isTransient(error)) return;
  if (!isNetworkError(error)) return toast(LATER);
  markOfflineAnnounced();
  toast(OFFLINE);
}

/**
 * Saves AniList progress at a chapter's end with the tracking sheet's rules,
 * once per chapter per reader session.
 */
export function useReadingProgress(
  /** Undefined until it loads, or for a manga AniList doesn't hold. */
  manga:
    | {
        id: number;
        /** A local manga: its progress goes to the gist, not AniList. */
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
  const anilist = manga?.local ? undefined : manga;
  const entryId = anilist?.mediaListEntry?.id;
  const entry = useTrackingEntry(entryId);
  const { save, remove } = useSaveTracking(anilist ? key : null);
  const [notice, setNotice] = useState<Notice>();
  const done = useRef(new Set<string>());
  const notNow = useRef(false);
  // A second tap lands before the re-render that hides or disables the button.
  const busy = useRef(false);

  // A write settles only the notice it started from: another chapter's may
  // have replaced it meanwhile.
  const settle = (from: Notice, to?: Notice) =>
    setNotice((shown) => (shown === from ? to : shown));

  const reached = (chapter: Chapter) => {
    // Every list entry has a status: without one it hasn't loaded, and saving
    // would blank its fields.
    if (
      !manga ||
      done.current.has(chapter.id) ||
      (entryId != null && !entry?.status)
    )
      return;
    done.current.add(chapter.id);
    const finish = () => (key ? dropPosition(key, chapter.id) : undefined);
    // shortcut: no save for a local manga until P4 writes progress to the gist.
    if (manga.local) {
      finish();
      return;
    }
    const ids = { mediaId: manga.id, entryId };

    const result = readingSave(
      entryId == null ? null : entry,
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
        setNotice({ chapterId: chapter.id, state: "confirm", result });
      return;
    }
    // Shown before the write lands, so leaving early never hides it.
    const saving: Notice = { chapterId: chapter.id, state: "saving", result };
    setNotice(saving);
    // Offline already: the network notice says so, so no request or toast.
    if (!network$.online.peek()) {
      const kept = queueProgress(manga.id, entryId, result.after);
      const position = finish();
      return settle(saving, { ...saving, state: "saved", kept, position });
    }
    save(toSaveVariables(result.before, result.after, ids), {
      queueOffline: true,
    }).then(
      () => settle(saving, { ...saving, state: "saved", position: finish() }),
      (error) => {
        // Kept whatever the failure: a refused one waits in Activity as Not
        // sent, with Retry, rather than being lost.
        const kept = queueProgress(manga.id, entryId, result.after);
        announceKept(error);
        settle(saving, { ...saving, state: "saved", kept, position: finish() });
      },
    );
  };

  const add = () => {
    if (!manga || notice?.state !== "confirm" || busy.current) return;
    const ids = { mediaId: manga.id, entryId };
    busy.current = true;
    const saving: Notice = { ...notice, state: "saving" };
    setNotice(saving);
    const { before, after } = notice.result;
    const queue = () => {
      const kept = queueEdit(manga.id, undefined, before, after);
      settle(saving, { ...saving, state: "saved", kept });
    };
    if (!network$.online.peek()) {
      queue();
      busy.current = false;
      return;
    }
    save(toSaveVariables(before, after, ids), { queueOffline: true })
      .then(
        (entry) =>
          settle(saving, { ...saving, state: "saved", createdId: entry?.id }),
        (error) => {
          if (!isTransient(error)) return settle(saving, notice);
          announceKept(error);
          queue();
        },
      )
      .finally(() => {
        busy.current = false;
      });
  };

  const undo = () => {
    if (!manga || notice?.state !== "saved" || busy.current) return;
    const ids = { mediaId: manga.id, entryId };
    const { position } = notice;
    if (notice.kept) {
      undoKept(manga.id, notice.kept);
      if (position && key) restorePosition(key, position);
      settle(notice);
      return;
    }
    busy.current = true;
    const { before, after } = notice.result;
    (notice.createdId != null
      ? remove(notice.createdId)
      : save(toSaveVariables(after, before, ids))
    )
      .then(
        () => {
          if (position && key) restorePosition(key, position);
          settle(notice);
        },
        () => {},
      )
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
            onDevice: !!notice.kept,
          }
        : NONE,
    undo,
    add,
    notNow: () => {
      notNow.current = true;
      setNotice(undefined);
    },
  };
}
