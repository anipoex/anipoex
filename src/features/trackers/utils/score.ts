import { fromHundred, toHundred } from "@/features/manga/utils/score-scale";
import type { ScoreFormat } from "@/graphql/types.generated";
import type { Tracker } from "../tracker";

type Scale = Pick<Tracker, "toScore" | "fromScore">;

/** A score in the viewer's format as the site's; 0 is none. */
export const toSiteScore = (site: Scale, score: number, format: ScoreFormat) =>
  site.toScore(toHundred(score, format));

/** A site's score in the viewer's format; a low one never becomes none. */
export const fromSiteScore = (
  site: Scale,
  score: number,
  format: ScoreFormat,
) => (score ? fromHundred(site.fromScore(score), format) || 1 : 0);
