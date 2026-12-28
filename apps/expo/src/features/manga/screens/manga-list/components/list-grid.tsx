import { useApolloClient } from "@apollo/client/react";
import type { ObservablePrimitive } from "@legendapp/state";
import { useObserveEffect, useValue } from "@legendapp/state/react";
import { useNavigation } from "expo-router";
import { cn } from "panelui-native/utils/cn";
import { type ReactElement, useDeferredValue, useEffect } from "react";
import { Platform } from "react-native";
import { loadDownloaded } from "@/features/downloads";
import { MangaGrid } from "@/features/manga/components/manga-grid";
import type { MangaListState } from "@/features/manga/hooks/use-manga-list";
import { listOptions$ } from "@/features/manga/state/list-options";
import {
  exitSelect,
  select$,
  showForSelect,
} from "@/features/manga/state/select-mode";
import type { ListKey } from "@/features/manga/utils/parse-list";
import { noop } from "@/utils/utils";
import { ListEmpty } from "./list-empty";

/** The height a select toolbar covers over the grid's foot, in dp. */
const SELECT_BAR = Platform.OS === "android" ? 88 : 56;

/** The grid for one list; the caller owns the data (`useMangaList`). */
export function ListGrid({
  status,
  list,
  query$,
  genre$,
  header,
  onScreen = true,
}: {
  /** The list shown, which Add files a new manga in. */
  status: ListKey;
  list: MangaListState;
  query$: ObservablePrimitive<string>;
  genre$: ObservablePrimitive<string>;
  /** Scrolls with the grid, above it (the genre and view controls). */
  header?: ReactElement;
  /** The list select mode acts on; false for a pager's other pages. */
  onScreen?: boolean;
}) {
  const client = useApolloClient();
  // Android resets scroll per options; genre chips are only tapped at the top.
  const scrollKey = useValue(() =>
    Platform.OS === "android" ? JSON.stringify(listOptions$.get()) : undefined,
  );
  // Deferred: every card redraws, and the bar and the closing menu go first.
  const selecting = useDeferredValue(
    useValue(() => onScreen && select$.active.get()),
  );
  useObserveEffect(() => {
    const manga = list.manga$.get();
    const entries = list.entries$.get();
    if (onScreen) showForSelect(entries, manga);
  }, [onScreen]);
  // Only another tab ends select mode: Manage lists pushes over it.
  const navigation = useNavigation();
  useEffect(() => {
    if (onScreen)
      return navigation.getParent()?.addListener("blur", exitSelect);
  }, [navigation, onScreen]);

  return (
    <MangaGrid
      className={cn(
        "gutters px-gx pb-gb",
        // Room for the select toolbar over the last row; `!` beats pb-gb.
        selecting && "pb-[calc(var(--spacing-gb)+4.5rem)]!",
      )}
      bottomInset={selecting ? SELECT_BAR : 0}
      manga$={list.manga$}
      loading={list.loading && !list.refetching}
      empty={<ListEmpty status={status} genre$={genre$} query$={query$} />}
      header={header}
      scrollKey={scrollKey}
      refreshing={list.refetching}
      // Every page's cards: by page, a switch redrew both lists' cards.
      selectable
      selecting={selecting}
      onRefresh={() => {
        // Not awaited: a picked folder walks its whole tree per manga.
        loadDownloaded().catch(noop);
        return Promise.all([
          list.refetch(),
          client.refetchQueries({ include: ["MangaListCounts"] }),
        ]);
      }}
    />
  );
}
