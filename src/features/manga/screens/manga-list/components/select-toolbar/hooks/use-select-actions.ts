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
  planDeletes,
  planDownloads,
  plural,
  queuedMembership,
  withList,
} from "@/features/manga/utils/batch-actions";
import { downloadArgs } from "@/features/manga/utils/download-args";
import { mangaKey } from "@/features/manga/utils/manga-key";
import { network$ } from "@/state/network";
import { session$ } from "@/state/session";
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

/**
 * Sends what a batch queued under one live toast. What isn't sent stays
 * queued and goes out later on its own; the toast's outcome says why.
 */
async function send(ids: number[], doing: string, words: BatchWords) {
  if (!ids.length) return;
  const total = ids.length;
  // One manga has no steps to count: just the text.
  const live = toast.progress(
    `${doing} ${plural(total, words.one, words.many)}…`,
    { bar: total > 1 },
  );
  const stop = observe(() => {
    const { sent, failed } = batchTally(ids, pendingEntries$.get());
    const settled = sent + failed;
    if (total > 1 && settled)
      live.update(`${doing} ${settled} of ${total}…`, settled / total);
  });
  const tally = () => batchTally(ids, pendingEntries$.peek());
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

/** What each toolbar row does to the picked manga, read when pressed. */
export function useSelectActions(confirm: Confirm): SelectActions {
  const membership = useListMembership();
  // AniList's, under what's still queued: a batch shows only once sent.
  const known = (mediaId: number, entryId: number) =>
    queuedMembership(membership.get(entryId), pendingEntries$[mediaId].peek());
  const listed = () =>
    selectedEntries().flatMap((m) => {
      const entryId = m.mediaListEntry?.id;
      return entryId == null ? [] : [{ m, entryId }];
    });

  return {
    download: (pick) => {
      const plan = planDownloads(selectedEntries(), pick, (m) =>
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
      const changed = listed().filter(
        ({ m, entryId }) => known(m.id, entryId).status !== status,
      );
      for (const { m, entryId } of changed)
        queueBatchEdit(m.id, entryId, { status }, true);
      void send(
        changed.map(({ m }) => m.id),
        "Saving",
        SAVED,
      );
    },

    setList: (name, on) => {
      const ids: number[] = [];
      for (const { m, entryId } of listed()) {
        const lists = withList(known(m.id, entryId).lists, name, on);
        if (!lists) continue;
        queueBatchEdit(m.id, entryId, { customLists: lists });
        ids.push(m.id);
      }
      void send(ids, "Saving", SAVED);
    },

    manageLists: () => router.push("/manga/custom-lists"),

    scan: (everything) => {
      if (libraryScan$.peek()) {
        toast("A scan is already running");
        return;
      }
      void scanReading({ everything, entries: selectedEntries() });
    },

    deleteDownloads: () => {
      const plan = planDeletes(
        selectedEntries().map(({ id }) => id),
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
      const entries = listed();
      if (!entries.length) return;
      confirm(
        {
          title: `Remove ${plural(entries.length, "manga", "manga")} from your list?`,
          description: "Their progress, score and dates on AniList go too.",
          confirmLabel: "Remove",
          destructive: true,
        },
        () => {
          for (const { m, entryId } of entries)
            queueRemoval(m.id, entryId, false);
          void send(
            entries.map(({ m }) => m.id),
            "Removing",
            REMOVED,
          );
        },
      );
    },
  };
}
