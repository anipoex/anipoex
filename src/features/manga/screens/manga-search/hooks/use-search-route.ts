import { useLocalSearchParams, useRouter } from "expo-router";
import { useMangaSearch } from "@/features/manga/hooks/use-manga-search";
import { rememberSearch } from "@/features/manga/state/search-history";
import {
  parseSearchParams,
  type SearchParams,
  toSetParams,
} from "@/features/manga/utils/search-params";
import { useRecommended } from "./use-recommended";

/** The search lives in the URL: every change replaces its params. */
export function useSearchRoute() {
  const router = useRouter();
  const params = parseSearchParams(useLocalSearchParams());
  const recommended = !!params.recommended;
  const all = useMangaSearch(params, { skip: recommended });
  const suggested = useRecommended(params, recommended);
  const search = recommended
    ? { ...suggested, hasMore: false, loadMore: () => {} }
    : { ...all, refetch: () => void all.refetch().catch(() => {}) };

  const update = (next: SearchParams) => router.setParams(toSetParams(next));

  // In recommended mode the text narrows the suggestions, as a filter does.
  const submit = (text: string) => {
    const q = text.trim() || undefined;
    if (q) rememberSearch(q);
    update({ ...params, q });
  };

  // A native field can't submit empty: emptying it is what drops the text.
  const clear = params.q
    ? () => update({ ...params, q: undefined })
    : undefined;

  return { params, search, update, submit, clear };
}
