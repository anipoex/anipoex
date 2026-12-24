import { useCallback, useRef, useState } from "react";
import { Dialog, type DialogAction } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { MANGA_STATUSES } from "@/features/manga/constants";
import type { MangaKey } from "@/features/manga/utils/manga-key";
import {
  LinkError,
  linkSeries,
  readSides,
  type Side,
  type Sides,
} from "@/features/trackers/mangaupdates/state/link";
import { failed, succeeded } from "@/utils/haptics";

interface Pick {
  series: string;
  title: string;
  sides: Sides;
}

const summary = ({ status, progress, rating }: Side) =>
  [MANGA_STATUSES[status], `ch. ${progress}`, rating && `★ ${rating}`]
    .filter(Boolean)
    .join(", ");

/** Links `link` to a series, asking first which side's data to keep. */
export function useLinkChoice(
  link: MangaKey | undefined,
  {
    onStart,
    onRead,
    onError,
    onLinked,
  }: {
    onStart: (text: string) => void;
    onRead?: () => void;
    onError: (text: string) => void;
    onLinked: () => void;
  },
) {
  // Kept while the dialog closes, so its words don't change as it fades.
  const [pick, setPick] = useState<Pick | null>(null);
  const [open, setOpen] = useState(false);
  // A ref, so a double tap's second press sees the first one running.
  const busy = useRef(false);

  const choose = useCallback(
    async (series: string, title: string) => {
      if (!link || busy.current) return;
      busy.current = true;
      onStart("Reading your MangaUpdates list…");
      try {
        setPick({ series, title, sides: await readSides(link, series) });
        onRead?.();
        setOpen(true);
      } catch (error) {
        failed();
        onError(
          error instanceof LinkError
            ? error.message
            : "Couldn't read your MangaUpdates list",
        );
      } finally {
        busy.current = false;
      }
    },
    [link, onStart, onRead, onError],
  );

  const confirm = async (
    { series, title, sides }: Pick,
    keep: "mine" | "theirs",
  ) => {
    if (!link || busy.current) return;
    busy.current = true;
    try {
      await linkSeries(link, series, sides, keep);
      succeeded();
      toast(`Linked to “${title}”`);
      onLinked();
    } catch (error) {
      failed();
      onError(error instanceof LinkError ? error.message : "Couldn't link it");
    } finally {
      busy.current = false;
    }
  };

  const { mine, theirs, differ } = pick?.sides ?? {};
  const actions: DialogAction[] =
    pick && differ && mine && theirs
      ? [
          {
            label: `Keep this one's (${summary(mine)})`,
            onPress: () => void confirm(pick, "mine"),
          },
          {
            label: `Keep MangaUpdates' (${summary(theirs)})`,
            onPress: () => void confirm(pick, "theirs"),
          },
        ]
      : [
          {
            label: "Link",
            onPress: () => pick && void confirm(pick, "mine"),
          },
        ];
  // The side further along comes first, as the default.
  if (differ && (theirs?.progress ?? 0) > (mine?.progress ?? 0))
    actions.reverse();

  return {
    choose,
    dialog: (
      <Dialog
        title={`Link to “${pick?.title ?? ""}”?`}
        description={
          differ
            ? "It's already on your MangaUpdates list with other values. Keep which?"
            : "Your saves of this manga go to your MangaUpdates list too."
        }
        open={open}
        onOpenChange={setOpen}
        actions={actions}
        alert
      />
    ),
  };
}
