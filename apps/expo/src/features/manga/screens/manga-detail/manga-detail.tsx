import { Computed, useObservable, useValue } from "@legendapp/state/react";
import { Stack, useIsFocused, useRouter } from "expo-router";
import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { Host } from "@/components/ui/host";
import { refreshDownloaded } from "@/features/downloads";
import {
  installedLoaded$,
  isRuntimeAvailable,
  RUNTIME_UNAVAILABLE,
  refreshInstalled,
  useAllInstalledSources,
} from "@/features/extensions";
import { OffsetSheet } from "@/features/manga/components/offset-sheet";
import { useMangaEntry } from "@/features/manga/hooks/use-manga-entry";
import { useRouteMangaKey } from "@/features/manga/hooks/use-route-manga-key";
import { useSourceChapters } from "@/features/manga/hooks/use-source-chapters";
import { useSourceMatch } from "@/features/manga/hooks/use-source-match";
import { useSourceSearch } from "@/features/manga/hooks/use-source-search";
import { startTitleSearch } from "@/features/manga/state/title-search";
import { localCatalog } from "@/features/manga/utils/catalog";
import {
  anilistIdOf,
  keyParts,
  mangaHref,
} from "@/features/manga/utils/manga-key";
import { clearNewChapters } from "@/features/manga/utils/new-chapter-notifications";
import {
  readerHref,
  sourceListHref,
} from "@/features/manga/utils/source-list-href";
import { searchTitles } from "@/features/manga/utils/source-match";
import { findTracker } from "@/features/trackers/registry";
import { client } from "@/graphql/client";
import { useMaxHeaderHeight } from "@/hooks/use-max-header-height";
import { noop } from "@/utils/utils";
import { ContinueSync } from "./components/continue-sync";
import { DetailList } from "./components/detail-list";
import { DetailToolbar } from "./components/detail-toolbar";
import type { ContinueAction } from "./hooks/use-continue";
import { heldBy } from "./utils/held-by";
import { refreshReviews } from "./utils/reviews";

export function MangaDetail() {
  const key = useRouteMangaKey();
  const anilistId = key && anilistIdOf(key);
  const maxHeaderHeight = useMaxHeaderHeight();
  const { manga, loading, fetching, refreshing, refresh, unreachable, queued } =
    useMangaEntry(key);
  const sources = useAllInstalledSources();
  const { match, matching } = useSourceMatch(key);
  // Web: the header shows the title once it scrolls away.
  const titleOut$ = useObservable(false);
  // Read by the rows and buttons, not by this screen.
  const continue$ = useObservable<ContinueAction | null>(null);
  const router = useRouter();
  // Destructured so `refreshAll` only changes with the match: each new toolbar
  // re-renders the whole stack.
  const {
    chapters,
    season,
    earlier,
    next,
    loading: chaptersLoading,
    refreshing: chaptersRefreshing,
    error,
    refresh: refreshChapters,
  } = useSourceChapters(key, match);

  const { resume, pick } = useSourceSearch(manga);
  const [resumed, setResumed] = useState(false);
  const [picked, setPicked] = useState(false);
  const loaded = useValue(installedLoaded$);
  const pendingId = match?.manga === undefined ? match?.sourceId : undefined;

  // A series a local manga holds opens as that manga, as search shows it.
  const held = useValue(() =>
    key ? heldBy(key, localCatalog.holder(key)) : undefined,
  );
  // Focused only: a replace hits the top route, a sheet over it otherwise.
  const focused = useIsFocused();
  useEffect(() => {
    if (held && focused) router.replace(mangaHref(held));
  }, [held, focused, router]);

  // Seen here, its new chapters need no notification.
  useEffect(() => {
    if (key) clearNewChapters(key);
  }, [key]);

  // A pick without a manga is searched once each time the detail opens;
  // Refresh retries it after that.
  useEffect(() => {
    if (!pendingId || !manga || held || resumed) return;
    setResumed(true);
    resume(pendingId);
  }, [pendingId, manga, held, resume, resumed]);

  // With no pick at all, the best source by its probes is picked once when
  // the detail opens, as a scan would; its chapters then load.
  useEffect(() => {
    if (picked || !manga || held || !loaded) return;
    setPicked(true);
    pick();
  }, [picked, manga, held, loaded, pick]);

  // A new pick hides the previous source's rows so the loading state shows.
  const [rows, seasonRows, earlierRows, nextRows] = matching
    ? [[], [], [], []]
    : [chapters, season, earlier, next];
  const openContinue = () => {
    const action = continue$.peek();
    if (!key) return;
    if (action?.chapter) router.push(readerHref(key, action.chapter.id));
    else if (action) router.push(sourceListHref(key));
  };

  const refreshAll = () =>
    Promise.all([
      refresh(),
      refreshChapters(),
      refreshInstalled(),
      // The list's footer shows a failure, with its retry.
      anilistId != null && refreshReviews(client, anilistId).catch(noop),
      pendingId && resume(pendingId),
      // Picks up folders and files changed by hand.
      match && key && refreshDownloaded(key, match.sourceId).catch(noop),
    ]);
  const sourceName =
    sources.find((entry) => entry.id === match?.sourceId)?.name ??
    "this source";
  const empty = !match
    ? {
        title: "Pick a source",
        description: isRuntimeAvailable
          ? "Choose where to read this manga."
          : RUNTIME_UNAVAILABLE,
      }
    : match.manga === undefined
      ? {
          title: `Couldn't search ${sourceName}`,
          description: "Pull to refresh to try again.",
        }
      : match.manga === null
        ? {
            title: "No match",
            description: `This title wasn't found in ${sourceName}.`,
            actions: [
              {
                label: `Search on ${sourceName}`,
                // The sheet opens raised, with this source searching.
                onPress: () => {
                  if (manga)
                    void startTitleSearch(
                      manga.key,
                      [match.sourceId],
                      searchTitles(manga).search[0] ?? "",
                    );
                  if (key) router.push(sourceListHref(key, true));
                },
              },
              {
                label: "Choose another source",
                onPress: () => {
                  if (key) router.push(sourceListHref(key));
                },
              },
            ],
          }
        : error
          ? { title: "Couldn't load chapters", description: error }
          : { title: "No chapters available" };

  if (loading || held || !manga) {
    return (
      <>
        <Stack.Title large>{manga?.title?.userPreferred}</Stack.Title>
        <Host className="flex-1">
          {loading || held ? (
            <LoadingState />
          ) : (
            <EmptyState
              title={
                unreachable ? "Couldn't load this manga" : "Manga not found"
              }
              description={
                unreachable
                  ? `${findTracker(key && keyParts(key).source)?.name} didn't answer. Check your connection.`
                  : anilistId == null
                    ? "It isn't in your local catalog."
                    : "We couldn't find this manga on AniList."
              }
              actions={
                unreachable
                  ? [{ label: "Try again", onPress: () => void refresh() }]
                  : undefined
              }
            />
          )}
        </Host>
      </>
    );
  }

  return (
    <>
      <Stack.Title large>{manga.title?.userPreferred}</Stack.Title>
      {Platform.OS === "web" && (
        // A title function is never large: the header stays bare at the top.
        <Stack.Screen
          options={{
            headerTitle: ({ children }) => (
              <Computed>
                {() => (
                  <Typography
                    type="h2"
                    numberOfLines={1}
                    aria-hidden={!titleOut$.get()}
                    className={cn(
                      "transition-opacity duration-300",
                      !titleOut$.get() && "opacity-0",
                    )}
                  >
                    {children}
                  </Typography>
                )}
              </Computed>
            ),
          }}
        />
      )}
      {/* First: iOS collapses the large title only for a scroll view in the
          screen's first native child, and the toolbar's dialog is a Host. */}
      <DetailList
        manga={manga}
        refreshing={refreshing || chaptersRefreshing}
        onRefresh={refreshAll}
        maxHeaderHeight={maxHeaderHeight}
        chapters={seasonRows}
        earlier={earlierRows}
        next={nextRows}
        total={manga.chapters ?? seasonRows.length}
        loading={matching || chaptersLoading || (!!pendingId && !resumed)}
        empty={empty}
        continue$={continue$}
        onContinue={openContinue}
        titleOut$={titleOut$}
        community={{
          loading: fetching,
          onRetry: queued ? undefined : refresh,
        }}
      />
      <DetailToolbar
        manga={manga}
        chapters={rows}
        match={match}
        sourceName={sourceName}
        refreshing={refreshing || chaptersRefreshing}
        onRefresh={refreshAll}
      />
      <ContinueSync
        manga={manga}
        chapters={rows}
        match={match}
        continue$={continue$}
      />
      <OffsetSheet mangaKey={manga.key} />
    </>
  );
}
