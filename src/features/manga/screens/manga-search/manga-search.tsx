import { HeaderInsetView } from "@/components/layout/header-inset-view";
import { AddRow } from "@/features/local-catalog/components/add-row";
import { openAdd } from "@/features/local-catalog/utils/open-add";
import { MangaGrid } from "@/features/manga/components/manga-grid";
import {
  placeholderOf,
  withRecommended,
  withSource,
} from "@/features/manga/utils/search-params";
import { canReachMangaUpdates } from "@/features/trackers/mangaupdates/state/series";
import { SearchEmpty } from "./components/search-empty";
import { SearchFilters } from "./components/search-filters";
import { SearchHeader } from "./components/search-header";
import { SearchSource } from "./components/search-source";
import { useLinkPick } from "./hooks/use-link-pick";
import { useSearchRoute } from "./hooks/use-search-route";

/** AniList's manga for the URL's search, filters above the grid. */
export function MangaSearch() {
  const { params, search, busy, update, submit, clear } = useSearchRoute();
  const adding = !params.recommended && !params.link;
  const pick = useLinkPick(params.link);

  return (
    <>
      <SearchHeader
        title={
          params.link
            ? "Link to MangaUpdates"
            : params.recommended
              ? "For you"
              : undefined
        }
        placeholder={placeholderOf(params)}
        query={params.q}
        onSubmit={submit}
        onClear={clear}
      />
      <MangaGrid
        className="gutters px-gx pb-gb"
        manga$={search.manga$}
        community
        onPick={pick.onPick}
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
          <HeaderInsetView>
            <SearchSource params={params} onChange={update}>
              {!params.source && (
                <SearchFilters params={params} onChange={update} />
              )}
            </SearchSource>
          </HeaderInsetView>
        }
        footer={
          adding && params.q && !search.hasMore ? (
            <AddRow title={params.q} />
          ) : undefined
        }
        onEndReached={search.hasMore ? search.loadMore : undefined}
      />
      {pick.dialog}
    </>
  );
}
