import { useHeaderHeight } from "expo-router/react-navigation";
import { Platform } from "react-native";
import { Host } from "@/components/ui/host";
import { AddRow } from "@/features/local-catalog/components/add-row";
import { CAN_ADD, openAdd } from "@/features/local-catalog/utils/open-add";
import { MangaGrid } from "@/features/manga/components/manga-grid";
import {
  placeholderOf,
  withRecommended,
  withSource,
} from "@/features/manga/utils/search-params";
import { canReachMangaUpdates } from "@/features/trackers/mangaupdates/state/series";
import { SearchEmpty } from "./components/search-empty";
import {
  FiltersPanel,
  FiltersSummary,
  SearchFilters,
} from "./components/search-filters";
import { SearchHeader } from "./components/search-header";
import { SearchSource } from "./components/search-source";
import { useSearchRoute } from "./hooks/use-search-route";

/**
 * The grid and its filters are SwiftUI / Compose, in one Host; the Filters
 * sheet sits beside it.
 */
export function MangaSearch() {
  const { params, search, busy, update, submit, clear } = useSearchRoute();
  const adding = CAN_ADD && !params.recommended;
  const headerHeight = useHeaderHeight();
  const anilist = !params.source;
  const filters = anilist && (
    <SearchFilters params={params} onChange={update} />
  );
  // iOS puts them in the toolbar, as the manga list does.
  const ios = Platform.OS === "ios";

  return (
    <>
      <SearchHeader
        title={params.recommended ? "For you" : undefined}
        placeholder={placeholderOf(params)}
        query={params.q}
        onSubmit={submit}
        onClear={clear}
      />
      {ios && filters}
      <Host
        className="flex-1"
        // Android's header draws over the screen; iOS insets content itself.
        style={
          Platform.OS === "android" ? { marginTop: headerHeight } : undefined
        }
      >
        <MangaGrid
          community
          manga$={search.manga$}
          loading={search.loading}
          empty={
            <SearchEmpty
              params={params}
              error={search.error}
              onRetry={search.refetch}
              busy={busy}
              onSearchAll={() => update(withRecommended(params, false))}
              onSearchOther={
                canReachMangaUpdates
                  ? () => update(withSource(params, "mangaupdates"))
                  : undefined
              }
              onAdd={adding ? () => openAdd({ title: params.q }) : undefined}
            />
          }
          header={
            <SearchSource params={params} onChange={update}>
              {ios
                ? anilist && (
                    <FiltersSummary params={params} onChange={update} />
                  )
                : filters}
            </SearchSource>
          }
          footer={
            adding && params.q && !search.hasMore ? (
              <AddRow title={params.q} />
            ) : undefined
          }
          onEndReached={search.hasMore ? search.loadMore : undefined}
        />
      </Host>
      {anilist && <FiltersPanel params={params} onChange={update} />}
    </>
  );
}
