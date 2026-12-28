import { runtime, type SourcePage } from "@/features/extensions/runtime";

/** Some sources give a page a second: one asked for on arrival comes late. */
const PAGES_AHEAD = 5;

const loading = new WeakMap<SourcePage, Promise<string>>();

/** The page's image file. A page's row and the read-ahead share one request. */
export function loadPage(
  sourceId: string,
  page: SourcePage,
  fetchPage = runtime.pageImage,
) {
  const running = loading.get(page);
  if (running) return running;
  const load = fetchPage(sourceId, page);
  const done = () => void loading.delete(page);
  loading.set(page, load);
  load.then(done, done);
  return load;
}

/** Fetches the pages after the one on screen, `shown` counting from 1. */
export function loadAhead(
  sourceId: string,
  pages: SourcePage[],
  shown: number,
  fetchPage = runtime.pageImage,
) {
  for (const page of pages.slice(shown, shown + PAGES_AHEAD)) {
    // A failure shows once the page's own row asks for it.
    if (!page.local) loadPage(sourceId, page, fetchPage).catch(() => {});
  }
}
