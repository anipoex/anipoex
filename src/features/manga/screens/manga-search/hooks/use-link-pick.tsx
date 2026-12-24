import { useNavigation } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { Dialog, type DialogAction } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toast";
import { MANGA_STATUSES } from "@/features/manga/constants";
import { keyParts, type MangaKey } from "@/features/manga/utils/manga-key";
import type { MangaEntry } from "@/features/manga/utils/to-entries";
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

/** Links `link` to the pressed series, asking first which data to keep. */
export function useLinkPick(link: MangaKey | undefined) {
  const navigation = useNavigation();
  // Kept while the dialog closes, so its words don't change as it fades.
  const [pick, setPick] = useState<Pick | null>(null);
  const [open, setOpen] = useState(false);
  // A ref, so a double tap's second press sees the first one running.
  const busy = useRef(false);

  const onPick = useCallback(
    async (item: MangaEntry) => {
      if (!link || !item.key || busy.current) return;
      busy.current = true;
      const series = keyParts(item.key).id;
      toast("Reading your MangaUpdates list…");
      try {
        setPick({
          series,
          title: item.title?.userPreferred ?? "",
          sides: await readSides(link, series),
        });
        setOpen(true);
      } catch (error) {
        failed();
        toast.error(
          error instanceof LinkError
            ? error.message
            : "Couldn't read your MangaUpdates list",
        );
      } finally {
        busy.current = false;
      }
    },
    [link],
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
      if (navigation.isFocused()) navigation.goBack();
    } catch (error) {
      failed();
      toast.error(
        error instanceof LinkError ? error.message : "Couldn't link it",
      );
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
    onPick: link && onPick,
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
