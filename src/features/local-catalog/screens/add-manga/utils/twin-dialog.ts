import type { DialogProps } from "@/components/ui/dialog";
import type { Twin } from "@/features/local-catalog/utils/find-twin";
import type { MangaKey } from "@/features/manga/utils/manga-key";
import { mangaKey } from "@/features/manga/utils/manga-key";
import { anilist, mangaupdates } from "@/features/trackers/definitions";

/** What Save asks when the new manga may already exist. */
export function twinDialog(
  twin: Twin | undefined,
  {
    close,
    open,
    keep,
  }: {
    close: () => void;
    open: (key: MangaKey) => void;
    keep: (links?: Record<string, string>) => void;
  },
): DialogProps {
  const base = {
    open: !!twin,
    onOpenChange: (o: boolean) => !o && close(),
    alert: true,
  };
  const title = twin?.title ?? "";
  if (!twin || twin.kind === "yours")
    return {
      ...base,
      title: "Already in your lists",
      description: `“${title}” is already yours.`,
      actions: [
        { label: "Open it", onPress: () => twin && open(twin.key) },
        { label: "Add anyway", onPress: () => keep() },
      ],
    };
  const site = twin.kind === "anilist" ? anilist : mangaupdates;
  return {
    ...base,
    title: `Also on ${site.name}`,
    description: `${site.name} has “${title}”. Track it there, or add this one by hand.`,
    actions: [
      {
        label: `Use ${site.name}`,
        onPress: () =>
          open(
            twin.kind === "anilist"
              ? mangaKey("anilist", Number(twin.id))
              : mangaKey("mangaupdates", twin.id),
          ),
      },
      { label: "Add manually", onPress: () => keep({ [twin.kind]: twin.id }) },
      { label: "It's another manga", onPress: () => keep() },
    ],
  };
}
