import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { catalogFor } from "@/features/manga/utils/catalog";
import { anilistIdOf, type MangaKey } from "@/features/manga/utils/manga-key";
import type { MediaListStatus } from "@/graphql/types.generated";
import { session$ } from "@/state/session";
import { trackerOf } from "../registry";
import type { Tracker, TrackerId } from "../tracker";
import { TrackerAuthError } from "../utils/request";
import { fromSiteScore } from "../utils/score";
import { accountOf } from "./account";
import { setLink } from "./links";
import { forgetToken, valuesOf } from "./send";
import { forgetSends, queueSend } from "./sends";

/** A side's list data; the rating is in the site's scale. */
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

/** The manga's list data here and the series' on the site. */
export async function readSides(
  id: TrackerId,
  key: MangaKey,
  series: string,
): Promise<Sides> {
  checkSent(key);
  const tracker = trackerOf(id);
  const token = accountOf(id).token.peek();
  if (!token) throw new LinkError(`Sign in to ${tracker.name} again`);
  try {
    return await compare(tracker, key, series, token);
  } catch (error) {
    if (!(error instanceof TrackerAuthError)) throw error;
    forgetToken(id, token);
    throw new LinkError(`Sign in to ${tracker.name} again`);
  }
}

async function compare(
  tracker: Tracker,
  key: MangaKey,
  series: string,
  token: string,
): Promise<Sides> {
  const mine = await valuesOf(tracker, key);
  const listed = await tracker.read(token, series);
  if (!listed) return { mine, differ: false };
  const theirs = {
    // Kept as one status there (Rereading as Reading), it stays as it is here.
    status:
      mine && tracker.statusFor(mine.status) === listed.status
        ? mine.status
        : listed.status,
    progress: listed.chapter,
    rating: await tracker.readScore(token, series),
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
  id: TrackerId,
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
      score: fromSiteScore(
        trackerOf(id),
        theirs.rating || mine?.rating || 0,
        format,
      ),
    });
  }
  setLink(key, id, series);
  // What waited was for the series it was linked to before.
  forgetSends(id, key);
  if (keep === "mine" && mine)
    queueSend(id, key, { lower: true, ...(mine.rating && { score: true }) });
}

/** Stops sending the manga's saves; its entry on the site stays as it is. */
export function unlinkSeries(id: TrackerId, key: MangaKey) {
  setLink(key, id, null);
  forgetSends(id, key);
}
