import type { Review } from "../../utils/reviews";

export const reviewMeta = ({ author, score, votes }: Review) =>
  [author, score === undefined ? null : `${score}/100`, `${votes} helpful`]
    .filter(Boolean)
    .join(" · ");
