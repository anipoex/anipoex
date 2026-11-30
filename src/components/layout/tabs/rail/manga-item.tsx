import { router, useGlobalSearchParams, usePathname } from "expo-router";
import type { MouseEvent } from "react";
import { Icons } from "@/components/ui/icon";
import { MANGA_STATUSES } from "@/features/manga/constants";
import {
  useCustomLists,
  useMangaListCounts,
} from "@/features/manga/hooks/use-manga-list-counts";
import { parseList } from "@/features/manga/utils/parse-list";
import type { MediaListStatus } from "@/graphql/types.generated";
import type { TabRoute } from "../constants";
import type { useTabPress } from "../hooks/use-tab-press";
import { FilterItem, type FilterRow } from "./filter-item";
import { filterHref, useFilterPress } from "./hooks/use-filter-press";

const PATH = "/manga";
const EDIT_PATH = "/manga/custom-lists";
const STATUSES = Object.keys(MANGA_STATUSES) as MediaListStatus[];
const pushEdit = (href: string) => router.push(href as typeof EDIT_PATH);

/** Manga with its lists nested under it: statuses, then custom lists. */
export function MangaItem({
  item,
  focused,
  onPress,
  switchTab,
}: {
  item: TabRoute;
  focused: boolean;
  onPress: (event: MouseEvent) => void;
  switchTab: ReturnType<typeof useTabPress>["switchTab"];
}) {
  const counts = useMangaListCounts();
  const customLists = useCustomLists();
  const pathname = usePathname();
  const list = parseList(useGlobalSearchParams<{ list?: string }>().list);
  const press = useFilterPress({
    tab: "manga",
    pathname: PATH,
    focused,
    switchTab,
  });
  const pressEdit = useFilterPress({
    tab: "manga",
    pathname: EDIT_PATH,
    focused,
    switchTab,
    reach: pushEdit,
  });
  // On a detail or the reader no list is lit: Manga holds the pill.
  const here = pathname === PATH;
  const editing = pathname === EDIT_PATH;

  const listRow = (key: string, label: string, count?: number | null) => ({
    key,
    label,
    count,
    href: filterHref(PATH, { list: key }),
    active: here && list === key,
    onClick: press({ list: key }),
  });
  const rows: FilterRow[] = [
    ...STATUSES.map((key) => listRow(key, MANGA_STATUSES[key], counts[key])),
    "rule",
    ...(customLists ?? []).map(({ key, name, count }) =>
      listRow(key, name, count),
    ),
    {
      key: "edit",
      label: "Edit lists",
      icon: Icons.listEdit,
      href: EDIT_PATH,
      active: editing,
      onClick: pressEdit({}),
    },
  ];

  return (
    <FilterItem
      href={item.href}
      label={item.label}
      icon={focused ? item.icon.selected : item.icon.default}
      focused={focused}
      active={focused && !here && !editing}
      onPress={onPress}
      rows={rows}
    />
  );
}
