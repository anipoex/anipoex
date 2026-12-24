import { pendingEntries$ } from "@/features/manga/state/pending-entries";
import { anilistIdOf, type MangaKey } from "@/features/manga/utils/manga-key";
import { anilist } from "@/features/trackers/definitions";
import { canReach, trackers } from "@/features/trackers/registry";
import { accountOf } from "@/features/trackers/state/account";
import { linkOf } from "@/features/trackers/state/links";
import { sendsOf } from "@/features/trackers/state/sends";
import type { Tracker } from "@/features/trackers/tracker";
import {
  ROW_TONE,
  type RowKind,
  rowState,
} from "@/features/trackers/utils/row-state";
import { logosLabel } from "./label";

/**
 * How the manga stands on a tracker, AniList when none is given; undefined
 * when it isn't linked. Tracked.
 */
export function kindOf(key: MangaKey, tracker?: Tracker): RowKind | undefined {
  if (!tracker) {
    const pending = pendingEntries$[key];
    if (pending.error.get()) return "failed";
    return pending.at.get() ? "waiting" : "linked";
  }
  const { id, name } = tracker;
  if (!linkOf(key, id)) return;
  const send = sendsOf(id)[key];
  return rowState(
    {
      site: name,
      tracked: true,
      linked: true,
      user: !!accountOf(id).user.get(),
      token: !!accountOf(id).token.get(),
      canReach: canReach(tracker),
      waiting: !!send.at.get(),
      error: send.error.get(),
    },
    0,
  )?.kind;
}

/** The mark on a logo; none when there is nothing to tell. */
export const markOf = (kind: RowKind | undefined) =>
  kind === "waiting" ? "warning" : kind && ROW_TONE[kind];

/** What a screen reader says of all the logos. Tracked. */
export function standingLabel(key: MangaKey) {
  const local = anilistIdOf(key) == null;
  const sites = [...(local ? [] : [undefined]), ...trackers].flatMap(
    (tracker) => {
      const kind = kindOf(key, tracker);
      return kind ? [{ name: (tracker ?? anilist).name, kind }] : [];
    },
  );
  return logosLabel(sites, local);
}
