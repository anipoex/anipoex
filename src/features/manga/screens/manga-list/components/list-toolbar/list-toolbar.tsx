import { useApolloClient } from "@apollo/client/react";
import type { Observable } from "@legendapp/state";
import { useValue } from "@legendapp/state/react";
import { router, Stack } from "expo-router";
import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import { useState } from "react";
import { Toolbar } from "@/components/layout/toolbar";
import { Icons } from "@/components/ui/icon";
import { isRuntimeAvailable } from "@/features/extensions";
import { CAN_ADD, openAdd } from "@/features/local-catalog/utils/open-add";
import { MANGA_STATUS_ENTRIES } from "@/features/manga/constants";
import {
  ALL,
  genresOf,
  type MangaListStore,
  REFRESH_QUERIES,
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
import { enterSelect, select$ } from "@/features/manga/state/select-mode";
import { hasActiveFilters } from "@/features/manga/utils/list-options";
import type { ListKey } from "@/features/manga/utils/parse-list";
import { askToNotify } from "@/features/manga/utils/scan-activity";
import { MediaListStatus } from "@/graphql/types.generated";
import { useThemeColor } from "@/hooks/use-theme-color";
import { LIST_ICONS } from "../../constants";
import { openOptionsSheet } from "../options-sheet";

const openActivity = () => router.push("/activity?filter=scans");
const openHistory = () => router.push("/manga/history");
const openCustomLists = () => router.push("/manga/custom-lists");

const scanWithNotice = (everything: boolean) => {
  askToNotify();
  void scanReading({ everything });
};

export interface ListToolbarProps {
  status: ListKey;
  /** The shown list: its genre is picked here, from the genres it holds. */
  list$: Observable<MangaListStore>;
  onSelect: (key: ListKey) => void;
}

/**
 * Web: below `md` the lists and the genre fold in here as menus. Its own
 * component, so a genre redraws only the toolbar.
 */
export function ListToolbar({ status, list$, onSelect }: ListToolbarProps) {
  const client = useApolloClient();
  const counts = useMangaListCounts();
  const customLists = useCustomLists();
  const wide = useBreakpoint().isAtLeast("md");
  const [primary, mutedForeground] = useThemeColor([
    "primary",
    "muted-foreground",
  ]);
  const genre = useValue(list$.genre);
  const genres = genresOf(useValue(list$.entries));
  const scanning = useValue(libraryScan$);
  const filtered = useValue(() => hasActiveFilters(listOptions$.filters.get()));
  const reading = status === MediaListStatus.Current;
  const selecting = useValue(select$.active);
  const [refetching, setRefetching] = useState(false);

  const refresh = () => {
    setRefetching(true);
    client
      .refetchQueries({ include: REFRESH_QUERIES })
      // The error link toasts it; this just stops an unhandled rejection.
      .catch(() => {})
      .finally(() => setRefetching(false));
  };

  return (
    <Toolbar loading={refetching}>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu
          hidden={wide}
          icon={Icons.list}
          accessibilityLabel="Lists"
        >
          {MANGA_STATUS_ENTRIES.map(([key, name]) => (
            <Stack.Toolbar.MenuAction
              key={key}
              icon={LIST_ICONS[key]}
              isOn={key === status}
              onPress={() => onSelect(key)}
            >
              {counts[key] == null ? name : `${name} (${counts[key]})`}
            </Stack.Toolbar.MenuAction>
          ))}
          {customLists?.map(({ key, name, count }) => (
            <Stack.Toolbar.MenuAction
              key={key}
              icon={Icons.customList}
              isOn={key === status}
              onPress={() => onSelect(key)}
            >
              {`${name} (${count})`}
            </Stack.Toolbar.MenuAction>
          ))}
          <Stack.Toolbar.MenuAction
            icon={Icons.listEdit}
            onPress={openCustomLists}
          >
            Manage lists…
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Menu
          hidden={wide}
          icon={Icons.tag}
          tintColor={genre !== ALL ? primary : undefined}
          accessibilityLabel="Genre"
        >
          {genres.map((name) => (
            <Stack.Toolbar.MenuAction
              key={name}
              isOn={name === genre}
              onPress={() => list$.genre.set(name)}
            >
              {name}
            </Stack.Toolbar.MenuAction>
          ))}
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Button
          hidden={!CAN_ADD || selecting}
          icon={Icons.add}
          onPress={() => openAdd({ list: status })}
          accessibilityLabel="Add manga"
        />
        <Stack.Toolbar.Button
          hidden={selecting}
          icon={Icons.select}
          onPress={() => enterSelect()}
          accessibilityLabel="Select"
        />
        <Stack.Toolbar.Button
          icon={Icons.history}
          onPress={openHistory}
          accessibilityLabel="History"
        />
        <Stack.Toolbar.Button
          icon={Icons.filter}
          onPress={openOptionsSheet}
          tintColor={filtered ? primary : undefined}
          accessibilityLabel="List options"
        />
        <Stack.Toolbar.Menu
          hidden={!isRuntimeAvailable || !reading}
          icon={Icons.scanList}
          tintColor={scanning ? primary : undefined}
          accessibilityLabel="Scan Reading"
        >
          <Stack.Toolbar.MenuAction
            hidden={scanning}
            icon={Icons.scanList}
            onPress={() => scanWithNotice(false)}
          >
            Scan for new chapters
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            hidden={scanning}
            icon={Icons.refresh}
            onPress={() => scanWithNotice(true)}
          >
            Rescan everything
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon={Icons.update} onPress={openActivity}>
            Activity
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            hidden={!scanning}
            icon={Icons.stop}
            onPress={stopReadingScan}
          >
            Stop scan
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Button
          icon={Icons.refresh}
          onPress={refresh}
          disabled={refetching}
          tintColor={refetching ? mutedForeground : undefined}
          accessibilityLabel="Refresh"
        />
      </Stack.Toolbar>
    </Toolbar>
  );
}
