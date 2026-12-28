import type { MenuItemDialogConfig } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { deleteDownloads, downloaded$ } from "@/features/downloads";
import { planDeletes, plural } from "./batch-actions";
import { mangaKey } from "./manga-key";

/** Asks before a step that writes much or can't be undone. */
export type Confirm = (
  dialog: MenuItemDialogConfig & { destructive?: boolean },
  onConfirm: () => void,
) => void;

/** Asks, then deletes these AniList manga's downloads from every source. */
export function confirmDeletes(
  ids: number[],
  confirm: Confirm,
  remove = deleteDownloads,
) {
  const plan = planDeletes(ids, downloaded$.peek());
  if (!plan.chapters) {
    toast("No downloads here");
    return;
  }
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
          remove(mangaKey("anilist", mangaId), sourceId, hashes).finally(() => {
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
}
