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
import {
  type AnilistSide,
  listsOf,
  moveToAnilist,
} from "@/features/local-catalog/utils/move-anilist";
import { MANGA_STATUSES } from "@/features/manga/constants";
import { MangaDetailDocument } from "@/features/manga/graphql/manga-detail.generated";
import {
  MangaListCountsDocument,
  UpdateMangaCustomListsDocument,
} from "@/features/manga/graphql/manga-list.generated";
import { MangaSearchDocument } from "@/features/manga/graphql/manga-search.generated";
import {
  anilistTwin,
  sameTitle,
  titlesOf,
} from "@/features/manga/utils/anilist-twin";
import { accountName } from "@/features/manga/utils/custom-lists";
import {
  keyParts,
  type MangaKey,
  mangaKey,
} from "@/features/manga/utils/manga-key";
import { saveTracking } from "@/features/manga/utils/save-tracking";
import { accountNames } from "@/features/manga/utils/to-counts";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { canReach, findTracker, trackers } from "@/features/trackers/registry";
import { seriesOf, storeSeries } from "@/features/trackers/state/series";
import type { Tracker } from "@/features/trackers/tracker";
import { client } from "@/graphql/client";
import { type MediaListStatus, MediaSort } from "@/graphql/types.generated";
import { network$ } from "@/state/network";
import { session$ } from "@/state/session";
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
  /** A move to AniList: the target, and lists AniList must create. */
  anilist?: { side: AnilistSide; missing: string[] };
};

const summary = (entry: ProgressEntry | undefined) =>
  [
    MANGA_STATUSES[entry?.status as MediaListStatus] ?? "In no list",
    `ch. ${entry?.progress ?? 0}`,
  ].join(", ");

const fileOf = (key: MangaKey) => {
  const { source, id } = keyParts(key);
  return source === "local" ? id : key;
};

/** Whether the manga at `key` is a live catalog row or tracker entry. */
function movable(key: MangaKey) {
  const docs = localCatalog$.docs.get();
  const { source, id } = keyParts(key);
  if (source !== "local") return isLiveEntry(docs?.progress.manga[key]);
  const row = docs?.catalog.manga.find((e) => e.id === Number(id));
  return !!row && isLive(row);
}

/** The site's id for the manga: the confirmed one, or a title search's. */
async function findOn(tracker: Tracker, manga: MangaDetail, from: MangaKey) {
  const docs = localCatalog$.docs.peek();
  const stored = docs && confirmedMatch(docs, from, tracker.id);
  if (stored) return stored;
  const search = manga.title?.userPreferred;
  if (!search) return undefined;
  const { series } = await tracker.search(search);
  const top = series[0];
  if (!top || !sameTitle([top.title, ...top.synonyms], titlesOf(manga)))
    return undefined;
  // The moved entry shows its title at once, not a stand-in until a read.
  storeSeries(tracker.id, top);
  return top.id;
}

/** AniList's manga for this one, with the viewer's entry: reads only. */
async function findOnAnilist(manga: MangaDetail, from: MangaKey) {
  const docs = localCatalog$.docs.peek();
  let id = Number(docs && confirmedMatch(docs, from, "anilist")) || undefined;
  const search = manga.title?.userPreferred;
  if (!id && search) {
    const { data } = await client.query({
      query: MangaSearchDocument,
      variables: { page: 1, search, sort: [MediaSort.SearchMatch] },
      context: { silent: true },
    });
    id = anilistTwin(data?.Page?.media, titlesOf(manga))?.id;
  }
  if (!id) return undefined;
  const { data } = await client.query({
    query: MangaDetailDocument,
    variables: { id },
    fetchPolicy: "network-only",
    context: { silent: true },
  });
  return data?.Media ?? undefined;
}

/** The account's custom lists as the cache has them, for the confirmation. */
function cachedNames() {
  const userId = session$.user.peek()?.id;
  if (userId == null) return [];
  return (
    accountNames(
      client.readQuery({
        query: MangaListCountsDocument,
        variables: { userId },
      }),
    ) ?? []
  );
}

const anilistWrites = {
  names: async () => {
    const userId = session$.user.peek()?.id;
    if (userId == null) throw new Error("Signed out");
    const { data } = await client.query({
      query: MangaListCountsDocument,
      variables: { userId },
      fetchPolicy: "network-only",
      context: { errorMessage: "Couldn't move it to AniList" },
    });
    const names = accountNames(data);
    // Sent back whole: without them, the new names would replace every list.
    if (!names) throw new Error("No custom lists read");
    return names;
  },
  setNames: (customLists: string[]) =>
    client.mutate({
      mutation: UpdateMangaCustomListsDocument,
      variables: { customLists },
      context: { errorMessage: "Couldn't create the lists" },
    }),
  save: (variables: Parameters<typeof saveTracking>[1]) =>
    saveTracking(variables.mediaId, variables),
};

const moveLocally = (
  docs: Parameters<typeof moveEntry>[0] | undefined,
  from: MangaKey,
  to: MangaKey,
  now: number,
  keep: MoveKeep,
) => docs && moveEntry(docs, from, to, now, keep);

async function apply(plan: Plan, keep: MoveKeep) {
  const { from, to, site, anilist } = plan;
  try {
    const now = Date.now();
    const docs = () => localCatalog$.docs.peek();
    const next = anilist
      ? await moveToAnilist(
          { from, side: anilist.side, keep, now },
          { docs, anilist: anilistWrites },
        )
      : moveLocally(docs(), from, to, now, keep);
    if (!next) {
      failed();
      toast.error(
        anilist && keep === "from"
          ? "Saved on AniList, but it changed on another device since"
          : "It changed on another device since",
      );
      return;
    }
    void commitMove({ from, to }, next);
    toast(`Moved to ${site}`);
  } catch {
    // The error link toasted; nothing on the device changed.
  }
}

/** Moves a manga of the user's catalog to another tracker or AniList. */
export function useMoveMenu(manga: MangaDetail) {
  const key = manga.key;
  const source = key && keyParts(key).source;
  const can = useValue(() => !!key && movable(key));
  const signedIn = useValue(
    () => !!session$.token.get() && !!session$.user.get()?.scoreFormat,
  );
  const online = useValue(network$.online);
  const [plan, setPlan] = useState<Plan | null>(null);
  // Refs, so a double tap's second press sees the first one running.
  const finding = useRef(false);
  const moving = useRef(false);

  const find = async (site: string, read: () => Promise<Plan | undefined>) => {
    if (finding.current) return;
    finding.current = true;
    toast(`Looking on ${site}…`);
    try {
      const found = await read();
      if (found) setPlan(found);
      else toast(`Not found on ${site}`);
    } catch {
      failed();
      toast.error(`${site} can't be reached`);
    } finally {
      finding.current = false;
    }
  };

  const toTracker = (tracker: Tracker, from: MangaKey) =>
    find(tracker.name, async () => {
      const id = await findOn(tracker, manga, from);
      if (!id) return undefined;
      const to = mangaKey(tracker.id, id);
      const files = localCatalog$.docs.peek()?.progress.manga;
      const existing = files?.[to];
      return {
        from,
        to,
        site: tracker.name,
        title:
          seriesOf(tracker.id).byId.peek()?.[id]?.title ??
          manga.title?.userPreferred ??
          "",
        own: files?.[fileOf(from)],
        existing: isLiveEntry(existing) ? existing : undefined,
      };
    });

  const toAnilist = (from: MangaKey) =>
    find("AniList", async () => {
      const media = await findOnAnilist(manga, from);
      const format = session$.user.peek()?.scoreFormat;
      if (!media || !format) return undefined;
      const own = localCatalog$.docs.peek()?.progress.manga[fileOf(from)];
      const entry = media.mediaListEntry;
      const names = cachedNames();
      return {
        from,
        to: mangaKey("anilist", media.id),
        site: "AniList",
        title: media.title?.userPreferred ?? "",
        own,
        existing: entry?.status
          ? {
              status: entry.status,
              progress: entry.progress ?? 0,
              updatedAt: 0,
            }
          : undefined,
        anilist: {
          side: { mediaId: media.id, entryId: entry?.id, format },
          missing: listsOf(own).filter((name) => !accountName(names, name)),
        },
      };
    });

  const confirm = async (plan: Plan, keep: MoveKeep) => {
    if (moving.current) return;
    const target = localCatalog$.docs.peek()?.progress.manga[plan.to];
    // A sync while it was open began or ended tracking the target: ask again.
    if (!plan.anilist && isLiveEntry(target) !== !!plan.existing) {
      setPlan({ ...plan, existing: isLiveEntry(target) ? target : undefined });
      return;
    }
    moving.current = true;
    try {
      await apply(plan, keep);
    } finally {
      moving.current = false;
    }
  };

  const items: MenuAction[] = [];
  if (can && key && source === "local")
    for (const tracker of trackers.filter(canReach))
      items.push({
        label: `Move to ${tracker.name}`,
        icon: Icons.move,
        disabled: !online,
        onPress: () => void toTracker(tracker, key),
      });
  if (can && key && signedIn && (source === "local" || findTracker(source)))
    items.push({
      label: "Move to AniList",
      icon: Icons.move,
      disabled: !online,
      onPress: () => void toAnilist(key),
    });

  const sides: DialogAction[] = plan?.existing
    ? [
        {
          label: `Keep this one's (${summary(plan.own)})`,
          onPress: () => void confirm(plan, "from"),
        },
        {
          label: `Keep ${possessive(plan.site)} (${summary(plan.existing)})`,
          onPress: () => void confirm(plan, "to"),
        },
      ]
    : [{ label: "Move", onPress: () => plan && void confirm(plan, "from") }];
  // The side with more progress comes first, as the default.
  const choices =
    plan?.existing && defaultKeep(plan.own, plan.existing) === "to"
      ? sides.toReversed()
      : sides;
  const missing = plan?.anilist?.missing ?? [];
  const lists = missing.map((name) => `“${name}”`).join(", ");

  const dialog = (
    <Dialog
      title={`Move to ${plan?.site ?? ""}?`}
      description={
        plan
          ? [
              `“${manga.title?.userPreferred ?? ""}” becomes ${possessive(plan.site)} “${plan.title}” (${keyParts(plan.to).id}), with its status, progress, score, dates and lists.`,
              plan.existing
                ? `You already track it there (${summary(plan.existing)}): keep which list data?`
                : "Its old entry goes, on every device that syncs this catalog.",
              missing.length > 0 &&
                `Keeping this one's creates ${missing.length > 1 ? "the lists" : "the list"} ${lists} on AniList.`,
            ]
              .filter(Boolean)
              .join(" ")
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
