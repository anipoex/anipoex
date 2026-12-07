import type { Review } from "../../utils/reviews";

export const reviewMeta = ({ author, score, votes }: Review) =>
  `${author} · ${score}/100 · ${votes} helpful`;
