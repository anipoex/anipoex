import {
  Button,
  HStack,
  List,
  Section,
  Spacer,
  VStack,
} from "@expo/ui/swift-ui";
import {
  buttonStyle,
  controlSize,
  fixedSize,
  listRowBackground,
  listStyle,
  scrollContentBackground,
} from "@expo/ui/swift-ui/modifiers";
import { useValue } from "@legendapp/state/react";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { memo, useDeferredValue, useMemo } from "react";
import { useWindowDimensions } from "react-native";
import { EmptyState } from "@/components/blocks/empty-state";
import { Text, useFont } from "@/components/native/swift-ui/text";
import { Dialog } from "@/components/ui/dialog";
import { Host } from "@/components/ui/host";
import { useActivityIds } from "@/features/activity/hooks/use-activity-ids";
import {
  type ActivityFilter,
  type ActivitySection,
  countsOf,
  emptyKind,
  parseFilter,
  sectionRows,
  visibleSections,
} from "@/features/activity/utils/filters";
import { SECTION_IDS } from "@/features/activity/utils/section-ids";
import { downloadsPending, split } from "@/features/activity/utils/state";
import { downloadsPaused$ } from "@/features/downloads";
import { usePicked } from "@/hooks/use-picked";
import { useThemeColor } from "@/hooks/use-theme-color";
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
  entries: "Swipe a change to discard it.",
};

type Row = { modifiers: ReturnType<typeof listRowBackground>[] };

/** Everything that runs or waits: scans, downloads, AniList changes, sync. */
export function Activity() {
  const router = useRouter();
  const params = useLocalSearchParams<{ filter?: string }>();
  const ids = useActivityIds();
  const statusShown = useValue(() => statusMode() !== "");

  const [filter, setFilter] = usePicked(
    parseFilter(params.filter),
    // `all` is the default: keep it out of the URL.
    (f: ActivityFilter) =>
      router.setParams({ filter: f === "all" ? undefined : f }),
  );
  const shown = useDeferredValue(filter);
  const counts = useMemo(() => countsOf(ids), [ids]);
  const empty = emptyKind(ids, shown, statusShown);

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
        // Joined, so the list re-renders only when a section comes or goes.
        <ActivityList sections={visibleSections(ids, shown).join()} />
      )}
    </>
  );
}

/**
 * Reads only the joined section names: inside a Host, its re-render re-runs
 * every row.
 */
const ActivityList = memo(function ActivityList({
  sections,
}: {
  sections: string;
}) {
  const modifiers = [listRowBackground(useThemeColor("surface-secondary"))];

  return (
    <Host className="flex-1">
      <List
        modifiers={[
          listStyle("insetGrouped"),
          scrollContentBackground("hidden"),
          useFont(),
        ]}
      >
        <StatusSection modifiers={modifiers} />
        {sections ? (
          (split(sections) as ActivitySection[]).map((section) => (
            <SectionView
              key={section}
              section={section}
              modifiers={modifiers}
            />
          ))
        ) : (
          <Section modifiers={[listRowBackground("clear")]}>
            <EmptyState title="Nothing here" />
          </Section>
        )}
      </List>
    </Host>
  );
});

function StatusSection({ modifiers }: Row) {
  const mode = useValue(statusMode);
  if (mode === "") return null;

  return <StatusCard mode={mode} modifiers={modifiers} />;
}

const SectionView = memo(function SectionView({
  section,
  modifiers,
}: Row & { section: ActivitySection }) {
  const ids = split(useValue(SECTION_IDS[section]));
  // Deferred: a group's chevron turns before its rows mount.
  const open = useDeferredValue(
    useValue(() =>
      section === "downloads" || section === "running"
        ? openGroupIds(section)
        : "",
    ),
  );
  if (!ids.length) return null;
  const rows = sectionRows(section, ids, openGroups(open));
  const title = sectionTitle(section, ids.length);
  const footer = FOOTERS[section];

  return (
    <Section
      modifiers={modifiers}
      header={
        section === "downloads" ? (
          <DownloadsHeader title={title} />
        ) : (
          <SectionHeader
            title={title}
            actions={headerActions(section, NO_DOWNLOADS)}
          />
        )
      }
      footer={footer ? <Text>{footer}</Text> : undefined}
    >
      <List.ForEach
        data={rows}
        keyExtractor={(row) => row.key}
        recycling={false}
      >
        {({ item: row }) =>
          row.kind !== "child" ? (
            <SectionItem section={section} id={row.id} />
          ) : row.section === "downloads" ? (
            <DownloadItem id={row.id} />
          ) : (
            <SourceItem {...sourceOf(row.id)} />
          )
        }
      </List.ForEach>
    </Section>
  );
});

function DownloadsHeader({ title }: { title: string }) {
  const paused = useValue(downloadsPaused$);
  const pending = useValue(downloadsPending);
  const failed = useValue(downloadsFailed);

  return (
    <SectionHeader
      title={title}
      actions={headerActions("downloads", { paused, pending, failed })}
    />
  );
}

function SectionHeader({
  title,
  actions,
}: {
  title: string;
  actions: HeaderAction[];
}) {
  const font = useFont("subheadline", "medium");
  // From XXL the title and both buttons no longer fit one row
  const stacked = useWindowDimensions().fontScale >= 1.2;
  const buttons = actions.map(({ label, onPress, confirm }) => {
    const modifiers = [
      buttonStyle("borderless"),
      controlSize("small"),
      font,
      // Else they share the row's width: "Cancel all" wrapped
      ...(stacked ? [] : [fixedSize()]),
    ];
    return confirm ? (
      <Dialog key={label} {...confirm} role="destructive" onConfirm={onPress}>
        <Dialog.Trigger>
          <Button label={label} modifiers={modifiers} />
        </Dialog.Trigger>
      </Dialog>
    ) : (
      <Button
        key={label}
        label={label}
        onPress={onPress}
        modifiers={modifiers}
      />
    );
  });

  return stacked ? (
    <VStack alignment="leading" spacing={4}>
      <Text>{title}</Text>
      <HStack>{buttons}</HStack>
    </VStack>
  ) : (
    <HStack>
      <Text>{title}</Text>
      <Spacer />
      {buttons}
    </HStack>
  );
}
