import { useFragment } from "@apollo/client/react";
import { useValue } from "@legendapp/state/react";
import { useRouter } from "expo-router";
import { memo, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Icons } from "@/components/ui/icon";
import {
  ContextMenu,
  type MenuAction,
  type MenuItem,
} from "@/components/ui/menu";
import { mangaDownloads } from "@/features/downloads";
import { deferredDownloadMenu } from "@/features/downloads/utils/download-menu";
import { isRuntimeAvailable } from "@/features/extensions";
import {
  MangaCard,
  type TitlePosition,
} from "@/features/manga/components/manga-card";
import { CURRENT_MARK } from "@/features/manga/components/manga-card/constants";
import type { CornerMark } from "@/features/manga/components/manga-card/utils/badges";
import { PUBLICATION_STATUSES } from "@/features/manga/constants";
import {
  MangaMediaFragmentDoc,
  MangaStatsFragmentDoc,
} from "@/features/manga/graphql/manga-fragments.generated";
import { useUnreadCount } from "@/features/manga/hooks/use-unread-count";
import { scanManga } from "@/features/manga/state/library-scan";
import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import {
  addLocalToPlanning,
  addToPlanning,
} from "@/features/manga/state/planning-adds";
import { isScanBusy } from "@/features/manga/state/probes";
import {
  enterSelect,
  select$,
  toggleSelect,
} from "@/features/manga/state/select-mode";
import { localCatalog } from "@/features/manga/utils/catalog";
import { communityCard } from "@/features/manga/utils/community-card";
import { confirmDeletes } from "@/features/manga/utils/confirm-deletes";
import {
  downloadArgs,
  downloadFlags,
} from "@/features/manga/utils/download-args";
import {
  aheadLabel,
  chaptersAheadOf,
} from "@/features/manga/utils/latest-chapter";
import {
  keyParts,
  type MangaKey,
  type MangaSource,
  mangaHref,
} from "@/features/manga/utils/manga-key";
import { toProgress } from "@/features/manga/utils/progress";
import { entryKey, type MangaEntry } from "@/features/manga/utils/to-entries";
import { anilist, PARALLEL } from "@/features/trackers/definitions";
import { linkOf } from "@/features/trackers/state/links";
import { MediaStatus } from "@/graphql/types.generated";
import { shareUrl } from "@/utils/copy-url";
import { openExternal } from "@/utils/open-external";
import { SelectMark } from "./select-mark";

/** Cards not on AniList say where they come from. */
const SOURCE_MARKS: Partial<
  Record<MangaSource, { mark: CornerMark; label: string }>
> = {
  local: { mark: { icon: Icons.device, color: "info" }, label: "Local" },
  ...Object.fromEntries(
    PARALLEL.map(({ id, name, logo }) => [
      id,
      { mark: { icon: Icons.website, logo, color: "info" }, label: name },
    ]),
  ),
};

/**
 * Progress from the cache, so it updates without a refetch: shown, spoken,
 * and the chapters left in the chosen source. A local manga brings its own.
 */
function useProgress({
  id,
  key,
  __typename,
  mediaListEntry,
  chapters,
}: Pick<
  MangaEntry,
  "id" | "key" | "__typename" | "mediaListEntry" | "chapters"
>) {
  const cached = useFragment({
    fragment: MangaMediaFragmentDoc,
    fragmentName: "MangaMedia",
    from: key ? null : { __typename, id },
  }).data;
  const data = key ? { mediaListEntry, chapters } : cached;
  const read = data.mediaListEntry?.progress ?? 0;
  const unread = useUnreadCount(entryKey({ id, key }), read);
  if (!data.mediaListEntry) {
    return {
      label: undefined,
      spoken: undefined,
      fraction: undefined,
      unread,
      read,
      listed: false,
    };
  }
  return { ...toProgress(read, data.chapters), unread, read, listed: true };
}

/**
 * On native it navigates on press, since `Link.Trigger` can't live in the
 * grid's Host. The label is a string: native `Text` drops component children.
 */
export const GridItem = memo(function GridItem({
  item,
  titlePosition,
  width,
  selectable = false,
  selecting = false,
  community = false,
  compact = false,
  onPick,
  link,
}: {
  item: MangaEntry;
  titlePosition?: TitlePosition;
  /** Required in the native grids: the card's height comes from it. */
  width?: number;
  /** Offers Select, and takes part in the list's select mode. */
  selectable?: boolean;
  /** The list is in select mode; the grid's, so entering it isn't held up. */
  selecting?: boolean;
  /**
   * AniList's score, rank and members in place of the viewer's own progress,
   * for catalog grids: search and Home's discovery rails.
   */
  community?: boolean;
  /** A dense grid (4 columns): the score drops its "%". */
  compact?: boolean;
  /** A press picks it instead of opening it, and it has no menu. */
  onPick?: (item: MangaEntry) => void;
  /** The manga a pick links: the series it has now is marked. */
  link?: MangaKey;
}) {
  const router = useRouter();
  const local = !!item.key;
  const origin = item.key && SOURCE_MARKS[keyParts(item.key).source];
  const progress = useProgress(item);
  // Any scan of the manga: a Scan all, a rescan or a title match.
  const key = entryKey(item);
  const scanning = useValue(() => isScanBusy(key));
  const downloads = useValue(() => mangaDownloads(key));
  const flags = useValue(() => downloadFlags(key, progress.read));
  const ahead = useValue(() => chaptersAheadOf(key, progress.read));
  const linked = useValue(() => {
    if (!link || !item.key) return false;
    const { source, id } = keyParts(item.key);
    return linkOf(link, source) === id;
  });
  // One added offline has no entry until it's sent.
  const queued = useValue(() => !local && !!pendingEntries$[item.id].get());
  // A row's dialog is known only once pressed, so the menu can't arm it.
  const [confirming, setConfirming] = useState<MenuAction | null>(null);
  const stats = useFragment({
    fragment: MangaStatsFragmentDoc,
    fragmentName: "MangaStats",
    from: local ? null : { __typename: item.__typename, id: item.id },
  });
  // AniList's community figures; a card from elsewhere has none.
  const badges =
    community && !local
      ? communityCard(stats.complete ? stats.data : {}, compact)
      : undefined;
  const title = item.title?.userPreferred;
  // The badge is a letter and the label a fraction: say both in words.
  const own = badges
    ? []
    : [
        progress.spoken,
        progress.unread === 0
          ? "up to date"
          : progress.unread && `${progress.unread} unread`,
        // Said where the badge shows its dot: at 0 unread.
        progress.unread === 0 && ahead > 0 && aheadLabel(ahead),
        downloads > 0 && `${downloads} downloaded`,
        scanning && "scanning sources",
        origin?.label,
        linked && "linked now",
      ];
  const spoken = [
    title,
    item.status && PUBLICATION_STATUSES[item.status],
    badges?.spoken,
    ...own,
  ]
    .filter(Boolean)
    .join(", ");
  const testID = `manga-card-${key}`;

  const card = (
    <MangaCard
      style={width ? { width } : undefined}
      cover={item.coverImage?.medium}
      coverColor={item.coverImage?.color}
      // Most of a list is still releasing: only the exceptions get a tag.
      status={item.status === MediaStatus.Releasing ? undefined : item.status}
      mark={linked ? CURRENT_MARK : origin?.mark}
      selecting={selecting}
      overlay={
        selecting ? (
          <SelectMark id={key} label={spoken} testID={testID} />
        ) : undefined
      }
      title={title}
      {...(badges
        ? badges.props
        : {
            label: progress.label,
            progress: progress.fraction,
            unread: progress.unread,
            ahead: ahead > 0,
            downloads,
            scanning,
          })}
      titlePosition={titlePosition}
      tilt
      accessibilityLabel={spoken}
      testID={testID}
      // Read on the press: `selecting` follows the mode a moment later.
      onPress={() => {
        if (selectable && select$.active.peek()) toggleSelect(key);
        else if (onPick) onPick(item);
        else router.push(mangaHref(key));
      }}
    />
  );

  const deleteAll = () =>
    confirmDeletes([item.id], (dialogConfig, onPress) =>
      setConfirming({
        label: "Delete downloads",
        destructive: true,
        onPressMode: "dialog",
        dialogConfig,
        onPress,
      }),
    );

  const url = anilist.mangaUrl(item.id);
  const config =
    confirming?.onPressMode === "dialog" ? confirming.dialogConfig : undefined;
  // manga-detail's More menu, after the Reading toolbar's scan for this manga
  // alone; a plain browser has no sources, so neither scans nor downloads.
  // shortcut: a local card offers only list edits; scans, downloads and
  // AniList's pages wait until local manga have them.
  const anilistItems: MenuItem[] = local
    ? []
    : [
        ...(isRuntimeAvailable
          ? [
              {
                heading: title ?? undefined,
                items: [
                  {
                    label: "Scan for new chapters",
                    icon: Icons.scanList,
                    disabled: scanning,
                    onPress: () => void scanManga(item, progress.read),
                  },
                  {
                    label: "Rescan everything",
                    icon: Icons.refresh,
                    disabled: scanning,
                    onPress: () =>
                      void scanManga(item, progress.read, { everything: true }),
                  },
                ],
              },
            ]
          : []),
        { label: "Share", icon: Icons.share, onPress: () => shareUrl(url) },
        ...(isRuntimeAvailable && (flags || downloads > 0)
          ? [
              deferredDownloadMenu(
                () => downloadArgs(item, progress.read),
                {
                  unread: flags.includes("unread"),
                  missing: flags.includes("missing"),
                },
                setConfirming,
                downloads > 0 ? deleteAll : undefined,
              ),
            ]
          : []),
        {
          label: "History",
          icon: Icons.history,
          onPress: () =>
            router.push({
              pathname: "/manga/history",
              params: { mediaId: item.id },
            }),
        },
        {
          label: "View on AniList",
          icon: Icons.openExternal,
          onPress: () => openExternal(url),
        },
      ];
  const items: MenuItem[] = [
    // A search result from another site is added from its detail.
    ...(progress.listed || queued || (item.key && !localCatalog.entry(item.key))
      ? []
      : [
          {
            label: "Add to Planning",
            icon: Icons.add,
            onPress: () =>
              void (item.key
                ? addLocalToPlanning(item.key)
                : addToPlanning(item.id)),
          },
        ]),
    ...(selectable
      ? [
          {
            items: [
              {
                label: "Select",
                icon: Icons.select,
                onPress: () => enterSelect(key),
              },
            ],
          },
        ]
      : []),
    ...anilistItems,
  ];

  // The menu is the dialog's trigger, as the house menu hangs its own: a
  // sibling would be another cell in a SwiftUI grid.
  return (
    <Dialog
      title={config?.title ?? ""}
      description={config?.description}
      confirmLabel={config?.confirmLabel ?? ""}
      role={confirming?.destructive ? "destructive" : undefined}
      onConfirm={() => confirming?.onPress()}
      open={!!config}
      onOpenChange={(open) => !open && setConfirming(null)}
      alert
    >
      <Dialog.Trigger>
        <ContextMenu
          items={items}
          disabled={selecting || !!onPick || !items.length}
        >
          {card}
        </ContextMenu>
      </Dialog.Trigger>
    </Dialog>
  );
});
