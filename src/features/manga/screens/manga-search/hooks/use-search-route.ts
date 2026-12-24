import { useLocalSearchParams, useRouter } from "expo-router";
import { useMangaSearch } from "@/features/manga/hooks/use-manga-search";
import { rememberSearch } from "@/features/manga/state/search-history";
import {
  parseSearchParams,
  type SearchParams,
  toSetParams,
} from "@/features/manga/utils/search-params";
import { canReachMangaUpdates } from "@/features/trackers/mangaupdates/state/series";
import { useRecommended } from "./use-recommended";
import { useSeriesSearch } from "./use-series-search";

/** The search lives in the URL: every change replaces its params. */
export function useSearchRoute() {
  const router = useRouter();
  const { source, link, ...anilist } = parseSearchParams(
    useLocalSearchParams(),
  );
  // A browser can't reach MangaUpdates: a link to it searches AniList.
  const params: SearchParams = !canReachMangaUpdates
    ? anilist
    : link
      ? { q: anilist.q, source: "mangaupdates", link }
      : source
        ? { ...anilist, source }
        : anilist;
  const recommended = !!params.recommended;
  const other = !!params.source;
  const all = useMangaSearch(params, { skip: recommended || other });
  const suggested = useRecommended(params, recommended);
  const series = useSeriesSearch(params.q, !other, !!params.link);
  const search = other
    ? { ...series, error: !!series.error }
    : recommended
      ? { ...suggested, hasMore: false, loadMore: () => {} }
      : { ...all, refetch: () => void all.refetch().catch(() => {}) };

  const update = (next: SearchParams) => router.setParams(toSetParams(next));

  // In recommended mode the text narrows the suggestions, as a filter does.
  const submit = (text: string) => {
    const q = text.trim() || undefined;
    if (q && !params.link) rememberSearch(q);
    update({ ...params, q });
  };

  // A native field can't submit empty: emptying it is what drops the text.
  const clear = params.q
    ? () => update({ ...params, q: undefined })
    : undefined;

  return {
    params,
    search,
    busy: series.error === "busy",
    update,
    submit,
    clear,
  };
}
