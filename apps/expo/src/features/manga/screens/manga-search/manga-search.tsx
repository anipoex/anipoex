import { HeaderInsetView } from "@/components/layout/header-inset-view";
import { AddRow } from "@/features/local-catalog/components/add-row";
import { openAdd } from "@/features/local-catalog/utils/open-add";
import { MangaGrid } from "@/features/manga/components/manga-grid";
import {
  placeholderOf,
  withRecommended,
  withSource,
} from "@/features/manga/utils/search-params";
import { trackerOf } from "@/features/trackers/registry";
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
  const pick = useLinkPick(params);

  return (
    <>
      <SearchHeader
        title={
          params.link && params.source
            ? `Link to ${trackerOf(params.source).name}`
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
        link={params.link}
        loading={search.loading}
        empty={
          <SearchEmpty
            params={params}
            error={search.error}
            onRetry={search.refetch}
            busy={busy}
            onSearchAll={() => update(withRecommended(params, false))}
            onSearchOther={(source) => update(withSource(params, source))}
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
