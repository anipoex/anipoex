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
  downloadSummary,
  planDeletes,
  planDownloads,
  plural,
  withList,
} from "@/features/manga/utils/batch-actions";
import { downloadArgs } from "@/features/manga/utils/download-args";
import type { SelectActions } from "../utils/select-menus";

/** Asks before a step that writes much or can't be undone. */
export type Confirm = (
  dialog: MenuItemDialogConfig & { destructive?: boolean },
  onConfirm: () => void,
) => void;

/**
 * Sends what a batch queued, then says what's still waiting: offline or past
 * the rate limit it stays queued and goes out later on its own.
 */
async function send(ids: number[]) {
  if (!ids.length) return;
  toast(`Saving ${plural(ids.length, "change")}`);
  await sendPending().catch(() => {});
  const left = ids.filter((id) => pendingEntries$[id].peek()).length;
  if (left)
    toast(`${plural(left, "change")} not sent yet: they'll go out later`);
}

/** What each toolbar row does to the picked manga, read when pressed. */
export function useSelectActions(confirm: Confirm): SelectActions {
  const membership = useListMembership();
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
        ({ entryId }) => membership.get(entryId)?.status !== status,
      );
      for (const { m, entryId } of changed)
        queueBatchEdit(m.id, entryId, { status }, true);
      void send(changed.map(({ m }) => m.id));
    },

    setList: (name, on) => {
      const ids: number[] = [];
      for (const { m, entryId } of listed()) {
        const lists = withList(membership.get(entryId)?.lists ?? [], name, on);
        if (!lists) continue;
        queueBatchEdit(m.id, entryId, { customLists: lists });
        ids.push(m.id);
      }
      void send(ids);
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
          const results = await Promise.allSettled(
            plan.groups.map(({ mangaId, sourceId, hashes }) =>
              deleteDownloads(mangaId, sourceId, hashes),
            ),
          );
          if (results.some(({ status }) => status === "rejected"))
            toast("Couldn't delete some downloads");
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
          for (const { m, entryId } of entries) queueRemoval(m.id, entryId);
          void send(entries.map(({ m }) => m.id));
        },
      );
    },
  };
}
