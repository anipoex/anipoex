import { observe } from "@legendapp/state";
import { router } from "expo-router";
import type { MenuItemDialogConfig } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { deleteDownloads, downloaded$ } from "@/features/downloads";
import { enqueue } from "@/features/downloads/state/download-queue";
import { startDownloads } from "@/features/downloads/state/run-downloads";
import { CONFIRM_ALL_ABOVE } from "@/features/downloads/utils/download-menu";
import { useListMembership } from "@/features/manga/hooks/use-manga-list-counts";
import { libraryScan$, scanReading } from "@/features/manga/state/library-scan";
import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import {
  queueBatchEdit,
  queueRemoval,
} from "@/features/manga/state/queue-entry";
import { selectedEntries } from "@/features/manga/state/select-mode";
import { sendPending } from "@/features/manga/state/send-pending";
import {
  type BatchWords,
  batchOutcome,
  batchTally,
  downloadSummary,
  editAll,
  localOutcome,
  planDeletes,
  planDownloads,
  plural,
  queuedMembership,
  withList,
} from "@/features/manga/utils/batch-actions";
import { catalogFor } from "@/features/manga/utils/catalog";
import { downloadArgs } from "@/features/manga/utils/download-args";
import { editLocal, localMembership } from "@/features/manga/utils/local-edit";
import { type MangaKey, mangaKey } from "@/features/manga/utils/manga-key";
import type { MangaEntry } from "@/features/manga/utils/to-entries";
import { setStatus as withStatus } from "@/features/manga/utils/tracking-form";
import { removesSent } from "@/features/trackers/mangaupdates/state/sends";
import { network$ } from "@/state/network";
import { session$ } from "@/state/session";
import { succeeded } from "@/utils/haptics";
import type { SelectActions } from "../utils/select-menus";

/** Asks before a step that writes much or can't be undone. */
export type Confirm = (
  dialog: MenuItemDialogConfig & { destructive?: boolean },
  onConfirm: () => void,
) => void;

const SAVED: BatchWords = { done: "Saved", one: "change" };
const REMOVED: BatchWords = { done: "Removed", one: "manga", many: "manga" };
const ACTIVITY = {
  label: "Activity",
  onAction: () => router.push("/activity?filter=send"),
};

/** Local manga picked, by key, and the AniList ones. */
function split(entries: MangaEntry[]) {
  const local: MangaKey[] = [];
  const anilist: MangaEntry[] = [];
  for (const m of entries) {
    if (m.key) local.push(m.key);
    else anilist.push(m);
  }
  return { local, anilist };
}

const QUIET = { quiet: true };

/**
 * Sends what a batch queued under one live toast. What isn't sent stays
 * queued and goes out later on its own; the toast's outcome says why.
 */
async function send(
  ids: number[],
  doing: string,
  words: BatchWords,
  /** Local manga the batch already saved, counted as sent. */
  saved = 0,
) {
  if (!ids.length) return;
  const total = ids.length + saved;
  // One manga has no steps to count: just the text.
  const live = toast.progress(
    `${doing} ${plural(total, words.one, words.many)}…`,
    { bar: total > 1 },
  );
  const stop = observe(() => {
    const { sent, failed } = batchTally(ids, pendingEntries$.get());
    const settled = sent + failed + saved;
    if (total > 1 && settled)
      live.update(`${doing} ${settled} of ${total}…`, settled / total);
  });
  const tally = () => {
    const counts = batchTally(ids, pendingEntries$.peek());
    return { ...counts, sent: counts.sent + saved };
  };
  try {
    await sendPending().catch(() => {});
    // A send already running took its ids before these were queued.
    if (tally().left && network$.online.peek())
      await sendPending().catch(() => {});
  } finally {
    stop();
  }
  // A sign-out clears the queue, which would read as all sent.
  if (!session$.token.peek()) return live.dismiss();
  const { label, variant } = batchOutcome(
    tally(),
    words,
    network$.online.peek(),
  );
  live.done(label, {
    variant,
    action: variant === "error" ? ACTIVITY : undefined,
  });
}

/**
 * Settles a batch: local saves land at once, so a batch of only those says
 * so itself; AniList's go out under `send`'s toast.
 */
async function settleBatch(
  local: Promise<{ changed: number; failed: number }>,
  ids: number[],
  doing: string,
  words: BatchWords,
) {
  const { changed, failed } = await local;
  const { failure, saved } = localOutcome({ changed, failed }, words);
  if (failure) toast(failure, { variant: "error" });
  if (ids.length) return send(ids, doing, words, changed);
  if (!saved) return;
  succeeded();
  toast(saved, { variant: "success" });
}

/** What each toolbar row does to the picked manga, read when pressed. */
export function useSelectActions(confirm: Confirm): SelectActions {
  const membership = useListMembership();
  // AniList's, under what's still queued: a batch shows only once sent.
  const known = (mediaId: number, entryId: number) =>
    queuedMembership(membership.get(entryId), pendingEntries$[mediaId].peek());
  const listed = (entries = selectedEntries()) =>
    entries.flatMap((m) => {
      const entryId = m.mediaListEntry?.id;
      return entryId == null ? [] : [{ m, entryId }];
    });

  return {
    download: (pick) => {
      const plan = planDownloads(split(selectedEntries()).anilist, pick, (m) =>
        downloadArgs(m, m.mediaListEntry?.progress ?? 0),
      );
      const run = () => {
        const queued = plan.items.length ? enqueue(plan.items) : 0;
        if (queued) startDownloads();
        toast(downloadSummary(queued, plan));
      };
      if (pick === "all" && plan.items.length > CONFIRM_ALL_ABOVE)
        confirm(
          {
            title: `Download ${plan.items.length} chapters?`,
            description:
              "They take space on this device until you delete them.",
            confirmLabel: "Download",
          },
          run,
        );
      else run();
    },

    setStatus: (status) => {
      const { local, anilist } = split(selectedEntries());
      const today = new Date();
      const saving = editAll(local, (key) =>
        editLocal(
          key,
          (form, total) =>
            form.status === status
              ? form
              : withStatus(form, status, total, today),
          QUIET,
        ),
      );
      const changed = listed(anilist).filter(
        ({ m, entryId }) => known(m.id, entryId).status !== status,
      );
      for (const { m, entryId } of changed)
        queueBatchEdit(m.id, entryId, { status }, true);
      void settleBatch(
        saving,
        changed.map(({ m }) => m.id),
        "Saving",
        SAVED,
      );
    },

    setList: (name, on) => {
      const { local, anilist } = split(selectedEntries());
      const saving = editAll(local, (key) => {
        const lists = withList(localMembership(key).lists, name, on);
        return lists
          ? editLocal(key, (form) => ({ ...form, customLists: lists }), QUIET)
          : Promise.resolve(false);
      });
      const ids: number[] = [];
      for (const { m, entryId } of listed(anilist)) {
        const lists = withList(known(m.id, entryId).lists, name, on);
        if (!lists) continue;
        queueBatchEdit(m.id, entryId, { customLists: lists });
        ids.push(m.id);
      }
      void settleBatch(saving, ids, "Saving", SAVED);
    },

    manageLists: () => router.push("/manga/custom-lists"),

    scan: (everything) => {
      if (libraryScan$.peek()) {
        toast("A scan is already running");
        return;
      }
      void scanReading({
        everything,
        entries: split(selectedEntries()).anilist,
      });
    },

    deleteDownloads: () => {
      // A local id can be an AniList one too: its downloads aren't the local's.
      const plan = planDeletes(
        split(selectedEntries()).anilist.map(({ id }) => id),
        downloaded$.peek(),
      );
      if (!plan.chapters) return;
      confirm(
        {
          title: `Delete ${plural(plan.chapters, "chapter")} from ${plural(plan.manga, "manga", "manga")}?`,
          description: "Removes them from this device.",
          confirmLabel: "Delete",
          destructive: true,
        },
        async () => {
          const total = plan.groups.length;
          const live =
            plan.manga > 1
              ? toast.progress(
                  `Deleting downloads from ${plural(plan.manga, "manga", "manga")}…`,
                )
              : undefined;
          let settled = 0;
          const results = await Promise.allSettled(
            plan.groups.map(({ mangaId, sourceId, hashes }) =>
              deleteDownloads(
                mangaKey("anilist", mangaId),
                sourceId,
                hashes,
              ).finally(() => {
                settled++;
                live?.update(
                  `Deleting downloads · ${settled} of ${total}…`,
                  settled / total,
                );
              }),
            ),
          );
          const failed = plan.groups.reduce(
            (n, { hashes }, i) =>
              results[i].status === "rejected" ? n + hashes.length : n,
            0,
          );
          const deleted = plan.chapters - failed;
          if (!live) {
            if (failed) toast("Couldn't delete some downloads");
          } else if (!failed)
            live.done(`Deleted ${plural(deleted, "chapter")}`, {
              variant: "success",
            });
          else
            live.done(
              deleted
                ? `Deleted ${plural(deleted, "chapter")} · couldn't delete ${failed}`
                : `Couldn't delete ${plural(failed, "chapter")}`,
              { variant: "error" },
            );
        },
      );
    },

    remove: () => {
      const picked = split(selectedEntries());
      const local = picked.local.filter((key) => {
        const { status, lists } = localMembership(key);
        return status || lists.length;
      });
      const entries = listed(picked.anilist);
      const total = entries.length + local.length;
      if (!total) return;
      const sent = [
        ...local,
        ...entries.map(({ m }) => mangaKey("anilist", m.id)),
      ].some(removesSent);
      confirm(
        {
          title: `Remove ${plural(total, "manga", "manga")} from your list?`,
          description: [
            !local.length
              ? "Their progress, score and dates on AniList go too."
              : entries.length
                ? "AniList's lose their progress, score and dates; local ones keep theirs."
                : "Their progress, score and dates stay for when you add them back.",
            sent &&
              "Linked ones also leave your MangaUpdates list; ratings there stay.",
          ]
            .filter(Boolean)
            .join(" "),
          confirmLabel: "Remove",
          destructive: true,
        },
        () => {
          const removing = editAll(local, async (key) => {
            await catalogFor(key).remove(key, 0, QUIET);
            return true;
          });
          for (const { m, entryId } of entries)
            queueRemoval(m.id, entryId, false);
          void settleBatch(
            removing,
            entries.map(({ m }) => m.id),
            "Removing",
            REMOVED,
          );
        },
      );
    },
  };
}
