import { useValue } from "@legendapp/state/react";
import { useRef, useState } from "react";
import { Dialog, type DialogAction } from "@/components/ui/dialog";
import { Icons } from "@/components/ui/icon";
import type { MenuAction } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { localCatalog$ } from "@/features/local-catalog/state/local-catalog";
import { commitMove } from "@/features/local-catalog/state/move-data";
import {
  isLive,
  isLiveEntry,
  type ProgressEntry,
} from "@/features/local-catalog/utils/files";
import {
  confirmedMatch,
  defaultKeep,
  type MoveKeep,
  moveEntry,
} from "@/features/local-catalog/utils/move";
import { MANGA_STATUSES } from "@/features/manga/constants";
import { sameTitle, titlesOf } from "@/features/manga/utils/anilist-twin";
import {
  keyParts,
  type MangaKey,
  mangaKey,
} from "@/features/manga/utils/manga-key";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { searchSeries } from "@/features/trackers/mangaupdates/mangaupdates";
import {
  canReachMangaUpdates,
  series$,
  storeSeries,
} from "@/features/trackers/mangaupdates/state/series";
import type { MediaListStatus } from "@/graphql/types.generated";
import { network$ } from "@/state/network";
import { failed } from "@/utils/haptics";

const possessive = (name: string) =>
  name.endsWith("s") ? `${name}'` : `${name}'s`;

/** A move the user is asked to confirm. */
type Plan = {
  from: MangaKey;
  to: MangaKey;
  site: string;
  title: string;
  /** Each side's list data; `existing` only when the target is tracked. */
  own?: ProgressEntry;
  existing?: ProgressEntry;
};

const summary = (entry: ProgressEntry | undefined) =>
  [
    MANGA_STATUSES[entry?.status as MediaListStatus] ?? "In no list",
    `ch. ${entry?.progress ?? 0}`,
  ].join(", ");

/** Whether the catalog row at `key` is live, so it can move. */
function movable(key: MangaKey) {
  const { source, id } = keyParts(key);
  const row = localCatalog$.docs
    .get()
    ?.catalog.manga.find((e) => e.id === Number(id));
  return source === "local" && !!row && isLive(row);
}

/** MangaUpdates' id for the manga: the confirmed one, or a title search's. */
async function findOnMangaUpdates(manga: MangaDetail, from: MangaKey) {
  const docs = localCatalog$.docs.peek();
  const stored = docs && confirmedMatch(docs, from, "mangaupdates");
  if (stored) return stored;
  const search = manga.title?.userPreferred;
  if (!search) return undefined;
  const { series } = await searchSeries(search);
  const top = series[0];
  if (!top || !sameTitle([top.title, ...top.synonyms], titlesOf(manga)))
    return undefined;
  // The moved entry shows its title at once, not a stand-in until a read.
  storeSeries(top);
  return top.id;
}

function apply({ from, to, site }: Plan, keep: MoveKeep) {
  const docs = localCatalog$.docs.peek();
  const next = docs && moveEntry(docs, from, to, Date.now(), keep);
  if (!next) {
    failed();
    toast.error("It changed on another device since");
    return;
  }
  void commitMove({ from, to }, next);
  toast(`Moved to ${site}`);
}

/** Move to MangaUpdates, for a manga of the user's own catalog. */
export function useMoveMenu(manga: MangaDetail) {
  const key = manga.key;
  const can = useValue(() => canReachMangaUpdates && !!key && movable(key));
  const online = useValue(network$.online);
  const [plan, setPlan] = useState<Plan | null>(null);
  // A ref, so a double tap's second press sees the first one running.
  const finding = useRef(false);

  const toMangaUpdates = async () => {
    if (!key || finding.current) return;
    finding.current = true;
    try {
      const id = await findOnMangaUpdates(manga, key);
      if (!id) {
        toast("Not found on MangaUpdates");
        return;
      }
      const to = mangaKey("mangaupdates", id);
      const files = localCatalog$.docs.peek()?.progress.manga;
      const existing = files?.[to];
      setPlan({
        from: key,
        to,
        site: "MangaUpdates",
        title:
          series$.byId.peek()?.[id]?.title ?? manga.title?.userPreferred ?? "",
        own: files?.[keyParts(key).id],
        existing: isLiveEntry(existing) ? existing : undefined,
      });
    } catch {
      failed();
      toast.error("MangaUpdates can't be reached");
    } finally {
      finding.current = false;
    }
  };

  const confirm = (plan: Plan, keep: MoveKeep) => {
    const target = localCatalog$.docs.peek()?.progress.manga[plan.to];
    // A sync while it was open began or ended tracking the target: ask again.
    if (isLiveEntry(target) !== !!plan.existing) {
      setPlan({ ...plan, existing: isLiveEntry(target) ? target : undefined });
      return;
    }
    apply(plan, keep);
  };

  const items: MenuAction[] = can
    ? [
        {
          label: "Move to MangaUpdates",
          icon: Icons.move,
          disabled: !online,
          onPress: () => void toMangaUpdates(),
        },
      ]
    : [];

  const sides: DialogAction[] = plan?.existing
    ? [
        {
          label: `Keep this one's (${summary(plan.own)})`,
          onPress: () => confirm(plan, "from"),
        },
        {
          label: `Keep ${possessive(plan.site)} (${summary(plan.existing)})`,
          onPress: () => confirm(plan, "to"),
        },
      ]
    : [{ label: "Move", onPress: () => plan && confirm(plan, "from") }];
  // The side with more progress comes first, as the default.
  const choices =
    plan?.existing && defaultKeep(plan.own, plan.existing) === "to"
      ? sides.toReversed()
      : sides;

  const dialog = (
    <Dialog
      title={`Move to ${plan?.site ?? ""}?`}
      description={
        plan
          ? `“${manga.title?.userPreferred ?? ""}” becomes ${possessive(plan.site)} “${plan.title}” (${keyParts(plan.to).id}), with its status, progress, score, dates and lists. ${
              plan.existing
                ? `You already track it there (${summary(plan.existing)}): keep which list data?`
                : "Its catalog entry goes, on every device that syncs this catalog."
            }`
          : undefined
      }
      open={!!plan}
      onOpenChange={(isOpen) => !isOpen && setPlan(null)}
      actions={choices}
      alert
    />
  );

  return { items, dialog };
}
