import {
  Box,
  Column,
  LazyColumn,
  Row,
  Spacer,
  TextButton,
} from "@expo/ui/jetpack-compose";
import {
  fillMaxSize,
  fillMaxWidth,
  padding,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { useValue } from "@legendapp/state/react";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useHeaderHeight } from "expo-router/react-navigation";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActiveFilters } from "@/components/blocks/active-filters";
import { EmptyState } from "@/components/blocks/empty-state";
import { GUTTER } from "@/components/native/constants";
import { pinnedScrollBehavior } from "@/components/native/jetpack-compose/pinned-scroll-behavior";
import { Text } from "@/components/native/jetpack-compose/text";
import { Dialog } from "@/components/ui/dialog";
import { Host } from "@/components/ui/host";
import { useActivityIds } from "@/features/activity/hooks/use-activity-ids";
import {
  type ActivityFilter,
  type ActivityRow,
  type ActivitySection,
  activityCount,
  countsOf,
  emptyKind,
  FILTER_TITLES,
  parseFilter,
  toRows,
} from "@/features/activity/utils/filters";
import { corners, downloadsPending } from "@/features/activity/utils/state";
import { downloadsPaused$ } from "@/features/downloads";
import { useSetHeaderScrolled } from "@/hooks/use-header-scroll";
import { usePicked } from "@/hooks/use-picked";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { ActivityToolbar } from "./components/activity-toolbar";
import { DownloadItem } from "./components/download-item";
import { SectionItem } from "./components/section-item";
import { SourceItem } from "./components/source-item";
import { StatusCard } from "./components/status-card";
import { ALL_CAUGHT_UP } from "./utils/all-caught-up";
import type { HeaderAction } from "./utils/download-actions";
import { headerActions, NO_DOWNLOADS } from "./utils/header-actions";
import { SECTION_DESCRIPTIONS, sectionTitle } from "./utils/section-header";
import {
  downloadsFailed,
  openGroupIds,
  openGroups,
  sourceOf,
} from "./utils/state";
import { statusMode } from "./utils/status-mode";

const FOOTERS: Partial<Record<ActivitySection, string>> = {
  ...SECTION_DESCRIPTIONS,
  entries: "Long-press a change to discard it.",
};

/** Everything that runs or waits: scans, downloads, AniList changes, sync. */
export function Activity() {
  const router = useRouter();
  const params = useLocalSearchParams<{ filter?: string }>();
  const ids = useActivityIds();
  // Deferred: a group's chevron turns before its rows mount.
  const open = useDeferredValue(useValue(openGroupIds));
  const statusShown = useValue(() => statusMode() !== "");
  const setHeaderScrolled = useSetHeaderScrolled();

  const [filter, setFilter] = usePicked(
    parseFilter(params.filter),
    // `all` is the default: keep it out of the URL.
    (f: ActivityFilter) =>
      router.setParams({ filter: f === "all" ? undefined : f }),
  );
  const shown = useDeferredValue(filter);
  const counts = useMemo(() => countsOf(ids), [ids]);
  const rows = useMemo(
    () => toRows(ids, shown, openGroups(open)),
    [ids, shown, open],
  );
  const empty = emptyKind(ids, shown, statusShown);

  // The scroll behavior leaves with the list: with nothing to scroll, the
  // header rests.
  useEffect(() => {
    if (empty === "all") setHeaderScrolled(false);
  }, [empty, setHeaderScrolled]);

  return (
    <>
      <Stack.Title>Activity</Stack.Title>
      <ActivityToolbar
        counts={counts}
        filter={filter}
        onFilterChange={setFilter}
      />
      {empty === "all" ? (
        <EmptyState {...ALL_CAUGHT_UP} />
      ) : (
        <ActivityList
          rows={rows}
          filter={filter}
          shown={shown}
          total={activityCount(counts[filter])}
          onClearFilter={() => setFilter("all")}
        />
      )}
    </>
  );
}

/** Takes plain props only: inside a Host, a re-render re-runs every row. */
function ActivityList({
  rows,
  filter,
  shown,
  total,
  onClearFilter,
}: {
  rows: ActivityRow[];
  filter: ActivityFilter;
  /** The filter `rows` follow, a moment behind `filter`. */
  shown: ActivityFilter;
  total: string;
  onClearFilter: () => void;
}) {
  const headerHeight = useHeaderHeight();
  const setHeaderScrolled = useSetHeaderScrolled();
  const insets = useSafeAreaInsets();
  const filters =
    filter === "all"
      ? []
      : [{ label: FILTER_TITLES[filter], clear: onClearFilter }];

  return (
    <Host className="flex-1" style={{ marginTop: headerHeight }}>
      <Box
        // Remount per filter, or Compose keeps the scroll on the old first
        // key; the scroll behavior starts over with it.
        key={shown}
        modifiers={[fillMaxSize(), pinnedScrollBehavior(setHeaderScrolled)]}
      >
        <LazyColumn
          modifiers={[fillMaxSize()]}
          contentPadding={{
            start: insets.left,
            end: insets.right,
            top: 8,
            bottom: GUTTER,
          }}
        >
          <StatusSection />
          <ActiveFilters filters={filters} total={total} />
          {rows.length === 0 && <EmptyState title="Nothing here" />}
          <LazyColumn.Items
            data={rows}
            keyExtractor={(row) => row.key}
            recycling={false}
          >
            {({ item: row }) =>
              row.kind === "header" ? (
                row.section === "downloads" ? (
                  <DownloadsLabel
                    title={sectionTitle("downloads", row.count)}
                  />
                ) : (
                  <Label
                    title={sectionTitle(row.section, row.count)}
                    actions={headerActions(row.section, NO_DOWNLOADS)}
                  />
                )
              ) : (
                <Column>
                  {row.kind === "child" ? (
                    row.section === "downloads" ? (
                      <DownloadItem
                        id={row.id}
                        {...corners(row.index, row.count)}
                      />
                    ) : (
                      <SourceItem
                        {...sourceOf(row.id)}
                        {...corners(row.index, row.count)}
                      />
                    )
                  ) : (
                    <SectionItem
                      section={row.section}
                      id={row.id}
                      {...corners(row.index, row.count)}
                    />
                  )}
                  {row.last && <Footer section={row.section} />}
                </Column>
              )
            }
          </LazyColumn.Items>
        </LazyColumn>
      </Box>
    </Host>
  );
}

function StatusSection() {
  const mode = useValue(statusMode);
  if (mode === "") return null;

  return <StatusCard mode={mode} />;
}

function DownloadsLabel({ title }: { title: string }) {
  const paused = useValue(downloadsPaused$);
  const pending = useValue(downloadsPending);
  const failed = useValue(downloadsFailed);

  return (
    <Label
      title={title}
      actions={headerActions("downloads", { paused, pending, failed })}
    />
  );
}

function Label({ title, actions }: { title: string; actions: HeaderAction[] }) {
  const m3 = useThemeM3Colors();
  const [confirming, setConfirming] = useState<HeaderAction | null>(null);

  return (
    <Row
      verticalAlignment="center"
      modifiers={[fillMaxWidth(), padding(GUTTER + 4, 16, GUTTER - 8, 4)]}
    >
      <Text style={{ typography: "labelLarge" }} color={m3.primary}>
        {title}
      </Text>
      <Spacer modifiers={[weight(1)]} />
      {actions.map((action) => (
        <TextButton
          key={action.label}
          onClick={
            action.confirm ? () => setConfirming(action) : action.onPress
          }
        >
          <Text style={{ typography: "labelLarge" }}>{action.label}</Text>
        </TextButton>
      ))}
      {confirming?.confirm && (
        <Dialog
          {...confirming.confirm}
          open
          onOpenChange={(open) => !open && setConfirming(null)}
          role="destructive"
          onConfirm={confirming.onPress}
        />
      )}
    </Row>
  );
}

function Footer({ section }: { section: ActivitySection }) {
  const m3 = useThemeM3Colors();
  const text = FOOTERS[section];
  if (!text) return null;

  return (
    <Text
      style={{ typography: "bodySmall" }}
      color={m3.onSurfaceVariant}
      modifiers={[padding(GUTTER + 16, 8, GUTTER, 0)]}
    >
      {text}
    </Text>
  );
}
