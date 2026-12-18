import { Box, IconButton } from "@expo/ui/jetpack-compose";
import { fillMaxSize } from "@expo/ui/jetpack-compose/modifiers";
import { useObservable, useValue } from "@legendapp/state/react";
import {
  router,
  Stack,
  useIsFocused,
  useLocalSearchParams,
  useRouter,
} from "expo-router";
import { useEffect, useState } from "react";
import { BackHandler } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LoadingState } from "@/components/blocks/loading-state";
import { Text } from "@/components/native/jetpack-compose/text";
import { TopAppBar } from "@/components/native/jetpack-compose/top-app-bar";
import { Host } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import { CAN_ADD, openAdd } from "@/features/local-catalog/utils/open-add";
import { MANGA_STATUS_ENTRIES } from "@/features/manga/constants";
import {
  emptyMangaList,
  type MangaListStore,
} from "@/features/manga/hooks/use-manga-list";
import {
  useCustomLists,
  useMangaListCounts,
} from "@/features/manga/hooks/use-manga-list-counts";
import {
  libraryScan$,
  scanReading,
  stopReadingScan,
} from "@/features/manga/state/library-scan";
import { listOptions$ } from "@/features/manga/state/list-options";
import {
  deselectAll,
  enterSelect,
  exitSelect,
  invertSelection,
  select$,
  selectAll,
} from "@/features/manga/state/select-mode";
import { hasActiveFilters } from "@/features/manga/utils/list-options";
import { type ListKey, parseList } from "@/features/manga/utils/parse-list";
import { MediaListStatus } from "@/graphql/types.generated";
import { useSearchQuery } from "@/hooks/use-search-query";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { ListPage } from "./components/list-page";
import { ListRedirect } from "./components/list-redirect";
import { OptionsSheet, openOptionsSheet } from "./components/options-sheet";
import { SelectToolbar } from "./components/select-toolbar";

const openCustomLists = () => router.push("/manga/custom-lists");
const openHistory = () => router.push("/manga/history");

const ACTIVITY_ITEM = {
  label: "Activity",
  icon: Icons.update,
  onPress: () => router.push("/activity?filter=scans"),
};
const SCAN_ITEMS = [
  {
    label: "Scan for new chapters",
    icon: Icons.scanList,
    onPress: () => void scanReading(),
  },
  {
    label: "Rescan everything",
    icon: Icons.refresh,
    onPress: () => void scanReading({ everything: true }),
  },
  ACTIVITY_ITEM,
];
const SCANNING_ITEMS = [
  ACTIVITY_ITEM,
  { label: "Stop scan", icon: Icons.stop, onPress: stopReadingScan },
];
const SELECT_ITEM = {
  label: "Select",
  icon: Icons.select,
  onPress: () => enterSelect(),
};
const HISTORY_ITEM = {
  label: "History",
  icon: Icons.history,
  onPress: openHistory,
};
const SELECTION = [
  { label: "Select all", icon: Icons.selectAll, onPress: selectAll },
  { label: "Deselect all", icon: Icons.deselectAll, onPress: deselectAll },
  {
    label: "Invert selection",
    icon: Icons.invertSelection,
    onPress: invertSelection,
  },
];

function MoreButton({
  onPress,
  color,
}: {
  onPress?: () => void;
  color?: string;
}) {
  return (
    <IconButton onClick={onPress} colors={{ contentColor: color }}>
      <Icon name={Icons.more} accessibilityLabel="More" color="inherit" />
    </IconButton>
  );
}

/** Add, Select, History and, on Reading, its scan: tinted while it runs. */
function MoreAction({ status }: { status: ListKey }) {
  const reading = status === MediaListStatus.Current;
  const scanning = useValue(libraryScan$);
  const m3 = useThemeM3Colors();

  return (
    <Menu
      items={[
        ...(CAN_ADD
          ? [
              {
                label: "Add manga",
                icon: Icons.add,
                onPress: () => openAdd({ list: status }),
              },
            ]
          : []),
        SELECT_ITEM,
        HISTORY_ITEM,
        ...(reading
          ? [
              {
                heading: "Reading",
                items: scanning ? SCANNING_ITEMS : SCAN_ITEMS,
              },
            ]
          : []),
      ]}
    >
      <MoreButton color={reading && scanning ? m3.primary : undefined} />
    </Menu>
  );
}

/** The contextual bar's title, alone in redrawing on a toggle. */
function SelectTitle() {
  const count = useValue(select$.count);
  return (
    <Text style={{ typography: "titleLarge" }}>{`${count} selected`}</Text>
  );
}

/** Tinted while a filter is on; the sort alone doesn't count. */
function OptionsAction() {
  const filtered = useValue(() => hasActiveFilters(listOptions$.filters.get()));
  const m3 = useThemeM3Colors();

  return (
    <IconButton
      onClick={openOptionsSheet}
      colors={{ contentColor: filtered ? m3.primary : undefined }}
    >
      <Icon
        name={Icons.filter}
        accessibilityLabel="List options"
        color="inherit"
      />
    </IconButton>
  );
}

/**
 * The bar and tabs sit in the screen's own Host, not the stack header, so they
 * leave together as a page scrolls. A page loads the first time it's shown.
 */
export function MangaList() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { list } = useLocalSearchParams<{ list?: string }>();
  const status = parseList(list);
  const counts = useMangaListCounts();
  const customLists = useCustomLists();
  const tabs = [
    ...MANGA_STATUS_ENTRIES.map(([key, title]) => ({
      key: key as ListKey,
      title,
      count: counts[key] ?? undefined,
    })),
    ...(customLists ?? []).map(({ key, name, count }) => ({
      key,
      title: name,
      count,
    })),
  ];
  // A custom list shows Reading's page until the lists load.
  const page = Math.max(
    0,
    tabs.findIndex(({ key }) => key === status),
  );
  const { query$, setQuery } = useSearchQuery();
  const [visited, setVisited] = useState(() => new Set([status]));
  const lists$ = useObservable(
    Object.fromEntries(
      [...MANGA_STATUS_ENTRIES.map(([key]) => key), status].map((key) => [
        key,
        emptyMangaList(),
      ]),
    ) as Record<ListKey, MangaListStore>,
  );

  const selecting = useValue(select$.active);
  const focused = useIsFocused();

  const select = (key: ListKey) => {
    exitSelect();
    router.setParams({ list: key });
  };

  // A detail opened over select mode (a link) pops on Back.
  useEffect(() => {
    if (!(selecting && focused)) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      exitSelect();
      return true;
    });
    return () => sub.remove();
  }, [selecting, focused]);

  useEffect(() => {
    if (!lists$[status].peek()) lists$[status].set(emptyMangaList());
    setVisited((seen) => (seen.has(status) ? seen : new Set(seen).add(status)));
  }, [status, lists$]);

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <Host className="flex-1">
        <Box modifiers={[fillMaxSize()]}>
          <TopAppBar
            // Contextual while selecting: close, the count, filters and the
            // selection's buttons.
            search={
              selecting
                ? undefined
                : { placeholder: "Search manga", onChangeText: setQuery }
            }
            scrollBehavior="enterAlways"
            tabs={tabs}
            page={page}
            // Not M3's 52dp: the labels line up with the search bar and covers.
            tabsEdgePadding={Math.max(insets.left, insets.right)}
            onPageChange={(index) => {
              const tab = tabs[index];
              if (index !== page && tab) select(tab.key);
            }}
            modifiers={[fillMaxSize()]}
          >
            {selecting && (
              <TopAppBar.NavigationIcon>
                <IconButton onClick={exitSelect}>
                  <Icon
                    name={Icons.close}
                    accessibilityLabel="Close"
                    color="inherit"
                  />
                </IconButton>
              </TopAppBar.NavigationIcon>
            )}
            <TopAppBar.Title>
              <SelectTitle />
            </TopAppBar.Title>
            {selecting ? (
              <TopAppBar.Actions>
                <OptionsAction />
                {SELECTION.map(({ label, icon, onPress }) => (
                  <IconButton key={label} onClick={onPress}>
                    <Icon
                      name={icon}
                      accessibilityLabel={label}
                      color="inherit"
                    />
                  </IconButton>
                ))}
              </TopAppBar.Actions>
            ) : (
              <TopAppBar.Actions>
                <IconButton onClick={openCustomLists}>
                  <Icon
                    name={Icons.listEdit}
                    accessibilityLabel="Manage lists"
                    color="inherit"
                  />
                </IconButton>
                <OptionsAction />
                <MoreAction status={status} />
              </TopAppBar.Actions>
            )}
            {tabs.map(({ key }) =>
              visited.has(key) ? (
                <ListPage
                  key={key}
                  status={key}
                  query$={query$}
                  list$={lists$[key]}
                  selectable={key === status}
                />
              ) : (
                <LoadingState key={key} variant="spinner" />
              ),
            )}
          </TopAppBar>
          <SelectToolbar />
        </Box>
        <OptionsSheet />
      </Host>
      <ListRedirect list={status} />
    </>
  );
}
