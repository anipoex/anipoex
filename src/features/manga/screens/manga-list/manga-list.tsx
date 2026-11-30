import { useObservable } from "@legendapp/state/react";
import {
  Stack,
  useLocalSearchParams,
  usePathname,
  useRouter,
} from "expo-router";
import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import { useEffect } from "react";
import { HeaderInsetView } from "@/components/layout/header-inset-view";
import {
  ALL,
  emptyMangaList,
  useMangaList,
} from "@/features/manga/hooks/use-manga-list";
import { exitSelect } from "@/features/manga/state/select-mode";
import {
  type ListKey,
  listTitle,
  parseList,
} from "@/features/manga/utils/parse-list";
import { useSearchQuery } from "@/hooks/use-search-query";
import { useStackSearchBarTheme } from "@/hooks/use-theme";
import { ListGrid } from "./components/list-grid";
import { ListHeader } from "./components/list-header";
import { ListRedirect } from "./components/list-redirect";
import { ListToolbar } from "./components/list-toolbar";
import { OptionsSheet } from "./components/options-sheet";
import { SelectToolbar } from "./components/select-toolbar";

/**
 * Web: the open list as the title; the rail lists them from `md`, and below
 * it the lists and the genre dropdown fold into the toolbar.
 */
export function MangaList() {
  const router = useRouter();
  const searchBarTheme = useStackSearchBarTheme();
  const { height } = useBreakpoint();
  const { list } = useLocalSearchParams<{ list?: string }>();
  const status = parseList(list);
  const { query$, setQuery } = useSearchQuery();
  const list$ = useObservable(emptyMangaList());
  const genre$ = list$.genre;
  const mangaList = useMangaList(status, query$, list$);
  const large = height > 640;
  const covered = usePathname() === "/manga/custom-lists";

  // On any list change (toolbar, rail, browser back): a genre picked in one
  // list may not exist in the next.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs per list.
  useEffect(() => {
    genre$.set(ALL);
    exitSelect();
  }, [status, genre$]);

  const select = (key: ListKey) => router.setParams({ list: key });

  return (
    <>
      <Stack.Title large={large}>{listTitle(status)}</Stack.Title>
      <Stack.SearchBar
        placeholder="Search manga"
        placement={large ? "stacked" : "integrated"}
        hideWhenScrolling={false}
        onChangeText={(e) => setQuery(e.nativeEvent.text)}
        onCancelButtonPress={() => setQuery("")}
        shouldShowHintSearchIcon={false}
        {...searchBarTheme}
      />
      <ListRedirect list={status} />
      <ListToolbar status={status} list$={list$} onSelect={select} />
      {/* The grid runs under the header, which blurs it once scrolled. */}
      <ListGrid
        list={mangaList}
        query$={query$}
        genre$={genre$}
        covered={covered}
        header={
          <HeaderInsetView>
            <ListHeader genre$={genre$} list={mangaList} />
          </HeaderInsetView>
        }
      />
      <SelectToolbar />
      <OptionsSheet />
    </>
  );
}
