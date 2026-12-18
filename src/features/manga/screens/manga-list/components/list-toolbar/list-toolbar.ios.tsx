import { useValue } from "@legendapp/state/react";
import { router, Stack } from "expo-router";
import { Icons } from "@/components/ui/icon";
import { CAN_ADD, openAdd } from "@/features/local-catalog/utils/open-add";
import { MANGA_STATUS_ENTRIES, mangaCount } from "@/features/manga/constants";
import { ALL, genresOf } from "@/features/manga/hooks/use-manga-list";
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
  enterSelect,
  exitSelect,
  select$,
} from "@/features/manga/state/select-mode";
import { hasActiveFilters } from "@/features/manga/utils/list-options";
import { MediaListStatus } from "@/graphql/types.generated";
import { useThemeColor } from "@/hooks/use-theme-color";
import { LIST_ICONS } from "../../constants";
import { openOptionsSheet } from "../options-sheet";
import type { ListToolbarProps } from "./list-toolbar";

const openActivity = () => router.push("/activity?filter=scans");
const openHistory = () => router.push("/manga/history");
const openCustomLists = () => router.push("/manga/custom-lists");

/**
 * Menus sit inline: `Stack.Toolbar` reads only its direct children, so a
 * wrapper component is dropped. Select mode adds a close button.
 */
export function ListToolbar({ status, list$, onSelect }: ListToolbarProps) {
  const counts = useMangaListCounts();
  const customLists = useCustomLists();
  const primary = useThemeColor("primary");
  const genre = useValue(list$.genre);
  const genres = genresOf(useValue(list$.entries));
  const scanning = useValue(libraryScan$);
  const filtered = useValue(() => hasActiveFilters(listOptions$.filters.get()));
  const reading = status === MediaListStatus.Current;
  const selecting = useValue(select$.active);

  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Menu
        icon={Icons.list}
        tintColor={genre !== ALL ? primary : undefined}
        accessibilityLabel="List and genre"
      >
        <Stack.Toolbar.Menu inline title="List">
          {MANGA_STATUS_ENTRIES.map(([key, name]) => {
            const count = counts[key];
            return (
              <Stack.Toolbar.MenuAction
                key={key}
                icon={LIST_ICONS[key]}
                isOn={key === status}
                subtitle={count == null ? undefined : mangaCount(count)}
                onPress={() => onSelect(key)}
              >
                {name}
              </Stack.Toolbar.MenuAction>
            );
          })}
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Menu inline title="Custom lists">
          {customLists?.map(({ key, name, count }) => (
            <Stack.Toolbar.MenuAction
              key={key}
              icon={Icons.customList}
              isOn={key === status}
              subtitle={mangaCount(count)}
              onPress={() => onSelect(key)}
            >
              {name}
            </Stack.Toolbar.MenuAction>
          ))}
          <Stack.Toolbar.MenuAction
            icon={Icons.listEdit}
            onPress={openCustomLists}
          >
            Manage lists…
          </Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
        <Stack.Toolbar.Menu title="Genre" icon={Icons.tag}>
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
      </Stack.Toolbar.Menu>
      <Stack.Toolbar.Button
        icon={Icons.filter}
        onPress={openOptionsSheet}
        tintColor={filtered ? primary : undefined}
        accessibilityLabel="List options"
      />
      <Stack.Toolbar.Menu
        icon={Icons.more}
        tintColor={reading && scanning ? primary : undefined}
        accessibilityLabel="More"
      >
        <Stack.Toolbar.MenuAction
          hidden={!CAN_ADD || selecting}
          icon={Icons.add}
          onPress={() => openAdd({ list: status })}
        >
          Add manga
        </Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction
          hidden={selecting}
          icon={Icons.select}
          onPress={() => enterSelect()}
        >
          Select
        </Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction icon={Icons.history} onPress={openHistory}>
          History
        </Stack.Toolbar.MenuAction>
        <Stack.Toolbar.Menu inline title="Reading" hidden={!reading}>
          <Stack.Toolbar.MenuAction
            hidden={scanning}
            icon={Icons.scanList}
            onPress={() => scanReading()}
          >
            Scan for new chapters
          </Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction
            hidden={scanning}
            icon={Icons.refresh}
            onPress={() => scanReading({ everything: true })}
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
      </Stack.Toolbar.Menu>
      <Stack.Toolbar.Button
        hidden={!selecting}
        separateBackground
        icon={Icons.close}
        onPress={exitSelect}
        accessibilityLabel="Close"
      />
    </Stack.Toolbar>
  );
}
