import { useHeaderHeight } from "expo-router/react-navigation";
import { Platform } from "react-native";
import { Host } from "@/components/ui/host";
import { MangaGrid } from "@/features/manga/components/manga-grid";
import { withRecommended } from "@/features/manga/utils/search-params";
import { SearchEmpty } from "./components/search-empty";
import {
  FiltersPanel,
  FiltersSummary,
  SearchFilters,
} from "./components/search-filters";
import { SearchHeader } from "./components/search-header";
import { useSearchRoute } from "./hooks/use-search-route";

/**
 * The grid and its filters are SwiftUI / Compose, in one Host; the Filters
 * sheet sits beside it.
 */
export function MangaSearch() {
  const { params, search, update, submit, clear } = useSearchRoute();
  const headerHeight = useHeaderHeight();
  const filters = <SearchFilters params={params} onChange={update} />;
  // iOS puts them in the toolbar, as the manga list does.
  const ios = Platform.OS === "ios";

  return (
    <>
      <SearchHeader
        title={params.recommended ? "For you" : undefined}
        placeholder={params.recommended ? "Search recommendations" : undefined}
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
              onSearchAll={() => update(withRecommended(params, false))}
            />
          }
          header={
            ios ? <FiltersSummary params={params} onChange={update} /> : filters
          }
          onEndReached={search.hasMore ? search.loadMore : undefined}
        />
      </Host>
      <FiltersPanel params={params} onChange={update} />
    </>
  );
}
