import { toast } from "@/components/ui/toast";
import { downloaded$ } from "@/features/downloads";
import type { DownloadMenuArgs } from "@/features/downloads/utils/download-menu";
import { pickFlags } from "@/features/downloads/utils/pick-chapters";
import { installed$, toSources } from "@/features/extensions";
import { chapters$, chaptersKey } from "../state/chapters";
import { countWith } from "../state/season-offsets";
import { source$ } from "../state/source";
import { mangaKey } from "./manga-key";
import { readMatch } from "./source-match";
import { toChapters } from "./to-chapters";
import type { MangaEntry } from "./to-entries";

/**
 * The manga's matched source, if installed here: a match synced from another
 * device can name one this device lacks. `track` reads with `get()`.
 */
export function installedMatch(mangaId: number, track = false) {
  const match = readMatch(
    track ? source$[mangaId].get() : source$[mangaId].peek(),
  );
  const installed = track ? installed$.get() : installed$.peek();
  return match?.manga &&
    installed.some(({ sources }) =>
      sources.some(({ id }) => id === match.sourceId),
    )
    ? match
    : undefined;
}

/**
 * The Download rows with something to take, "unread" and "missing" (All); ""
 * with no installed source. A list not stored yet leaves both on.
 */
export function downloadFlags(mangaId: number, progress: number) {
  const match = installedMatch(mangaId, true);
  if (!match?.manga) return "";
  const manga = mangaKey("anilist", mangaId);
  const key = chaptersKey(manga, match.sourceId);
  const stored = chapters$[key].get();
  if (stored?.manga.url !== match.manga.url) return "unread missing";
  const { offset, end } = countWith(
    manga,
    match.sourceId,
    stored.manga.title,
    stored.chapters,
  );
  const { unread, missing } = pickFlags(
    stored.chapters,
    stored.manga.title,
    progress,
    new Set(Object.keys(downloaded$[key].get() ?? {})),
    offset,
    end,
  );
  return `${unread ? "unread" : ""} ${missing ? "missing" : ""}`;
}

/** What the Download rows need, read when one is pressed. */
export function downloadArgs(
  item: MangaEntry,
  progress: number,
): DownloadMenuArgs | undefined {
  const match = installedMatch(item.id);
  if (!match?.manga) return undefined;
  const manga = mangaKey("anilist", item.id);
  const key = chaptersKey(manga, match.sourceId);
  const stored = chapters$[key].peek();
  const page = stored?.manga.url === match.manga.url ? stored : undefined;
  const count =
    page && countWith(manga, match.sourceId, page.manga.title, page.chapters);
  const source = toSources(installed$.peek(), { all: true }).find(
    ({ id }) => id === match.sourceId,
  );
  return {
    manga: {
      id: item.id,
      title: item.title?.userPreferred ?? "",
      cover: item.coverImage?.extraLarge ?? item.coverImage?.large ?? undefined,
    },
    source: { id: match.sourceId, name: source?.name ?? match.sourceId },
    // None stored leaves the picks empty; Delete needs only the downloads.
    chapters:
      page && count
        ? toChapters(page.chapters, match.manga.title, count.offset, count.end)
        : [],
    progress,
    downloadedHashes: new Set(Object.keys(downloaded$[key].peek() ?? {})),
    notify: toast,
  };
}
