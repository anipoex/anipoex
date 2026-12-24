import { fromHundred, toHundred } from "@/features/manga/utils/score-scale";
import { MediaListStatus, type ScoreFormat } from "@/graphql/types.generated";
import { mangaupdates } from "../definitions";
import { TrackerError, trackerRequest } from "../utils/request";

/** Its built-in lists by kind; a list the user made has a kind too. */
const LIST_IDS = {
  read: 0,
  wish: 1,
  complete: 2,
  unfinished: 3,
  hold: 4,
} as const;

export type ListKind = keyof typeof LIST_IDS;

const KINDS = Object.keys(LIST_IDS) as ListKind[];

const STATUSES: Record<ListKind, MediaListStatus> = {
  read: MediaListStatus.Current,
  wish: MediaListStatus.Planning,
  complete: MediaListStatus.Completed,
  unfinished: MediaListStatus.Dropped,
  hold: MediaListStatus.Paused,
};

export const statusOf = (list: ListKind) => STATUSES[list];

/** Rereading goes to Reading: MangaUpdates has no list for it. */
export const listOf = (status: MediaListStatus): ListKind =>
  KINDS.find((kind) => STATUSES[kind] === status) ?? "read";

/** A score in the viewer's format as MangaUpdates' 0 to 10; 0 is none. */
export const toRating = (score: number, format: ScoreFormat) =>
  toHundred(score, format) / 10;

/** A MangaUpdates rating in the viewer's format; a low one never becomes none. */
export const fromRating = (rating: number, format: ScoreFormat) =>
  rating ? fromHundred(rating * 10, format) || 1 : 0;

/** The series as the user's MangaUpdates lists have it. */
export interface Listed {
  listId: number;
  list: ListKind;
  chapter: number;
  volume?: number;
}

function numericId(series: string) {
  if (!/^\d+$/.test(series))
    throw new Error(`Not a MangaUpdates id: ${series}`);
  return Number(series);
}

const isMissing = (error: unknown) =>
  error instanceof TrackerError && error.status === 404;

/** Null when the series is in none of the user's lists. */
export async function readListed(
  token: string,
  series: string,
  fetchFn?: typeof fetch,
): Promise<Listed | null> {
  const path = `/lists/series/${numericId(series)}`;
  try {
    const raw = await trackerRequest<{
      list_id?: number;
      list_type?: string;
      status?: { chapter?: number; volume?: number };
    }>(mangaupdates, path, { token }, fetchFn);
    const listId = raw.list_id ?? LIST_IDS.read;
    return {
      listId,
      list:
        KINDS.find((kind) => kind === raw.list_type) ?? KINDS[listId] ?? "read",
      chapter: raw.status?.chapter ?? 0,
      ...(raw.status?.volume != null && { volume: raw.status.volume }),
    };
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

/** Puts the series in a list of that kind at that chapter; `current` as read. */
export async function saveListed(
  token: string,
  series: string,
  { list, chapter }: { list: ListKind; chapter: number },
  current: Listed | null,
  fetchFn?: typeof fetch,
) {
  const sameList = current?.list === list;
  if (sameList && current.chapter === chapter) return;
  const item = {
    series: { id: numericId(series) },
    list_id: sameList ? current.listId : LIST_IDS[list],
    // Sent back as read, so a chapter update can't clear it.
    status: {
      chapter,
      ...(current?.volume != null && { volume: current.volume }),
    },
  };
  await trackerRequest(
    mangaupdates,
    current ? "/lists/series/update" : "/lists/series",
    { method: "POST", body: [item], token },
    fetchFn,
  );
}

/** Takes the series off its list; its rating stays. */
export async function removeListed(
  token: string,
  series: string,
  fetchFn?: typeof fetch,
) {
  await trackerRequest(
    mangaupdates,
    "/lists/series/delete",
    { method: "POST", body: [numericId(series)], token },
    fetchFn,
  );
}

/** The user's rating, 0 to 10; 0 when there is none. */
export async function readRating(
  token: string,
  series: string,
  fetchFn?: typeof fetch,
) {
  const path = `/series/${numericId(series)}/rating`;
  try {
    const raw = await trackerRequest<{ rating?: number }>(
      mangaupdates,
      path,
      { token },
      fetchFn,
    );
    return raw?.rating ?? 0;
  } catch (error) {
    if (isMissing(error)) return 0;
    throw error;
  }
}

/** Sets the user's rating (see `toRating`); 0 clears it. */
export async function saveRating(
  token: string,
  series: string,
  rating: number,
  fetchFn?: typeof fetch,
) {
  const path = `/series/${numericId(series)}/rating`;
  if (rating) {
    const body = { rating };
    await trackerRequest(
      mangaupdates,
      path,
      { method: "PUT", body, token },
      fetchFn,
    );
    return;
  }
  try {
    await trackerRequest(
      mangaupdates,
      path,
      { method: "DELETE", token },
      fetchFn,
    );
  } catch (error) {
    if (!isMissing(error)) throw error;
  }
}
