import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { catalogFor } from "@/features/manga/utils/catalog";
import { anilistIdOf, type MangaKey } from "@/features/manga/utils/manga-key";
import type { MediaListStatus } from "@/graphql/types.generated";
import { session$ } from "@/state/session";
import { setLink } from "../../state/links";
import { TrackerAuthError } from "../../utils/request";
import { fromRating, listOf, readListed, readRating, statusOf } from "../list";
import { mangaupdatesAccount$ } from "./account";
import { forgetToken, valuesOf } from "./send";
import { queueSend, sends$ } from "./sends";

/** A side's list data; the rating is MangaUpdates' 0 to 10. */
export interface Side {
  status: MediaListStatus;
  progress: number;
  rating?: number;
}

export interface Sides {
  mine?: Side;
  theirs?: Side;
  /** Both have data and it isn't the same: the user picks one. */
  differ: boolean;
}

/** Why it can't be linked now, in words for the user. */
export class LinkError extends Error {}

/** A change still queued would go out after the link and undo the choice. */
function checkSent(key: MangaKey) {
  if (pendingEntries$[key].peek())
    throw new LinkError("Your last change hasn't reached AniList yet");
}

/** The manga's list data here and the series' on MangaUpdates. */
export async function readSides(key: MangaKey, series: string): Promise<Sides> {
  checkSent(key);
  const token = mangaupdatesAccount$.token.peek();
  if (!token) throw new LinkError("Sign in to MangaUpdates again");
  try {
    return await compare(key, series, token);
  } catch (error) {
    if (!(error instanceof TrackerAuthError)) throw error;
    forgetToken(token);
    throw new LinkError("Sign in to MangaUpdates again");
  }
}

async function compare(
  key: MangaKey,
  series: string,
  token: string,
): Promise<Sides> {
  const mine = await valuesOf(key);
  const listed = await readListed(token, series);
  if (!listed) return { mine, differ: false };
  const theirs = {
    // Rereading is Reading there: equal lists keep the status it has here.
    status:
      mine && listOf(mine.status) === listed.list
        ? mine.status
        : statusOf(listed.list),
    progress: listed.chapter,
    rating: await readRating(token, series),
  };
  return {
    mine,
    theirs,
    // A side with no score has nothing to lose, so it asks nothing.
    differ:
      !!mine &&
      (mine.status !== theirs.status ||
        mine.progress !== theirs.progress ||
        (!!mine.rating && !!theirs.rating && mine.rating !== theirs.rating)),
  };
}

/** Links the manga to `series` and makes both sides hold what `keep` has. */
export async function linkSeries(
  key: MangaKey,
  series: string,
  { mine, theirs }: Sides,
  keep: "mine" | "theirs",
) {
  checkSent(key);
  if (keep === "theirs" && theirs) {
    const format = session$.user.peek()?.scoreFormat;
    if (!format) throw new Error("The score format isn't known yet");
    // Before the link, so a save that fails leaves nothing linked.
    await catalogFor(key).saveProgress(key, {
      mediaId: anilistIdOf(key) ?? 0,
      status: theirs.status,
      progress: theirs.progress,
      score: fromRating(theirs.rating || mine?.rating || 0, format),
    });
  }
  setLink(key, "mangaupdates", series);
  // What waited was for the series it was linked to before.
  sends$[key].delete();
  if (keep === "mine" && mine)
    queueSend(key, { lower: true, ...(mine.rating && { score: true }) });
}

/** Stops sending the manga's saves; its MangaUpdates entry stays as it is. */
export function unlinkSeries(key: MangaKey) {
  setLink(key, "mangaupdates", null);
  sends$[key].delete();
}
