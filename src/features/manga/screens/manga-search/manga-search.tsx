import { HeaderInsetView } from "@/components/layout/header-inset-view";
import { MangaGrid } from "@/features/manga/components/manga-grid";
import { withRecommended } from "@/features/manga/utils/search-params";
import { SearchEmpty } from "./components/search-empty";
import { SearchFilters } from "./components/search-filters";
import { SearchHeader } from "./components/search-header";
import { useSearchRoute } from "./hooks/use-search-route";

/** AniList's manga for the URL's search, filters above the grid. */
export function MangaSearch() {
  const { params, search, update, submit, clear } = useSearchRoute();

  return (
    <>
      <SearchHeader
        title={params.recommended ? "For you" : undefined}
        placeholder={params.recommended ? "Search recommendations" : undefined}
        query={params.q}
        onSubmit={submit}
        onClear={clear}
      />
      <MangaGrid
        className="gutters px-gx pb-gb"
        manga$={search.manga$}
        community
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
          <HeaderInsetView>
            <SearchFilters params={params} onChange={update} />
          </HeaderInsetView>
        }
        onEndReached={search.hasMore ? search.loadMore : undefined}
      />
    </>
  );
}
