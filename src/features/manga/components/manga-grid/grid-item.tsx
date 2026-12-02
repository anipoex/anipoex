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
import { PUBLICATION_STATUSES } from "@/features/manga/constants";
import {
  MangaMediaFragmentDoc,
  MangaStatsFragmentDoc,
} from "@/features/manga/graphql/manga-fragments.generated";
import { useUnreadCount } from "@/features/manga/hooks/use-unread-count";
import { scanManga } from "@/features/manga/state/library-scan";
import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { addToPlanning } from "@/features/manga/state/planning-adds";
import { isScanBusy } from "@/features/manga/state/probes";
import {
  enterSelect,
  select$,
  toggleSelect,
} from "@/features/manga/state/select-mode";
import { communityBadges } from "@/features/manga/utils/community-stats";
import {
  downloadArgs,
  downloadFlags,
} from "@/features/manga/utils/download-args";
import {
  aheadLabel,
  chaptersAheadOf,
} from "@/features/manga/utils/latest-chapter";
import { mediaKey } from "@/features/manga/utils/msu";
import { toProgress } from "@/features/manga/utils/progress";
import type { MangaEntry } from "@/features/manga/utils/to-entries";
import { MediaRankType, MediaStatus } from "@/graphql/types.generated";
import { shareUrl } from "@/utils/copy-url";
import { openExternal } from "@/utils/open-external";
import { SelectMark } from "./select-mark";

/**
 * Progress from the cache, so it updates without a refetch: shown, spoken,
 * and the chapters left in the chosen source.
 */
function useProgress({
  id,
  __typename,
}: Pick<MangaEntry, "id" | "__typename">) {
  const { data } = useFragment({
    fragment: MangaMediaFragmentDoc,
    fragmentName: "MangaMedia",
    from: { __typename, id },
  });
  const read = data.mediaListEntry?.progress ?? 0;
  const unread = useUnreadCount(id, read);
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
  community = false,
  compact = false,
}: {
  item: MangaEntry;
  titlePosition?: TitlePosition;
  /** Required in the native grids: the card's height comes from it. */
  width?: number;
  /** Offers Select, and takes part in the list's select mode. */
  selectable?: boolean;
  /**
   * AniList's score, rank and members in place of the viewer's own progress,
   * for catalog grids: search and Home's discovery rails.
   */
  community?: boolean;
  /** A dense grid (4 columns): the score drops its "%". */
  compact?: boolean;
}) {
  const router = useRouter();
  const progress = useProgress(item);
  // Any scan of the manga: a Scan all, a rescan or a title match.
  const scanning = useValue(() => isScanBusy(mediaKey(item.id)));
  const downloads = useValue(() => mangaDownloads(item.id));
  const flags = useValue(() => downloadFlags(item.id, progress.read));
  const ahead = useValue(() => chaptersAheadOf(item.id, progress.read));
  const selecting = useValue(() => selectable && select$.active.get());
  // One added offline has no entry until it's sent.
  const queued = useValue(() => !!pendingEntries$[item.id].get());
  // A row's dialog is known only once pressed, so the menu can't arm it.
  const [confirming, setConfirming] = useState<MenuAction | null>(null);
  const stats = useFragment({
    fragment: MangaStatsFragmentDoc,
    fragmentName: "MangaStats",
    from: { __typename: item.__typename, id: item.id },
  });
  const badges = community
    ? communityBadges(stats.complete ? stats.data : {}, compact)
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
      ];
  const spoken = [
    title,
    item.status && PUBLICATION_STATUSES[item.status],
    badges?.spoken,
    ...own,
  ]
    .filter(Boolean)
    .join(", ");
  const toggle = () => toggleSelect(item.id);

  const card = (
    <MangaCard
      style={width ? { width } : undefined}
      cover={item.coverImage?.medium}
      coverColor={item.coverImage?.color}
      // Most of a list is still releasing: only the exceptions get a tag.
      status={item.status === MediaStatus.Releasing ? undefined : item.status}
      selecting={selecting}
      overlay={
        selecting ? <SelectMark id={item.id} label={spoken} /> : undefined
      }
      title={title}
      {...(badges
        ? {
            rank: badges.rank && {
              label: badges.rank.label,
              icon:
                badges.rank.type === MediaRankType.Rated
                  ? Icons.topRated
                  : Icons.popular,
            },
            score: badges.score,
            label: badges.members,
            labelIcon: Icons.person,
          }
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
      testID={`manga-card-${item.id}`}
      onPress={selecting ? toggle : () => router.push(`/manga/${item.id}`)}
    />
  );

  const url = `https://anilist.co/manga/${item.id}`;
  const config =
    confirming?.onPressMode === "dialog" ? confirming.dialogConfig : undefined;
  // manga-detail's More menu, after the Reading toolbar's scan for this manga
  // alone; a plain browser has no sources, so neither scans nor downloads.
  const items: MenuItem[] = [
    ...(progress.listed || queued
      ? []
      : [
          {
            label: "Add to Planning",
            icon: Icons.add,
            onPress: () => void addToPlanning(item.id),
          },
        ]),
    ...(selectable
      ? [
          {
            items: [
              {
                label: "Select",
                icon: Icons.select,
                onPress: () => enterSelect(item.id),
              },
            ],
          },
        ]
      : []),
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
    ...(isRuntimeAvailable && flags
      ? [
          deferredDownloadMenu(
            () => downloadArgs(item, progress.read),
            {
              unread: flags.includes("unread"),
              missing: flags.includes("missing"),
              downloaded: downloads > 0,
            },
            setConfirming,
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
        <ContextMenu items={items} disabled={selecting}>
          {card}
        </ContextMenu>
      </Dialog.Trigger>
    </Dialog>
  );
});
