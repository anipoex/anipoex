import { ScoreFormat } from "@/graphql/types.generated";

const SCALES = {
  [ScoreFormat.Point_100]: { max: 100, step: 1 },
  [ScoreFormat.Point_10Decimal]: { max: 10, step: 0.1 },
  [ScoreFormat.Point_10]: { max: 10, step: 1 },
  [ScoreFormat.Point_5]: { max: 5, step: 1 },
  [ScoreFormat.Point_3]: { max: 3, step: 1 },
} as const satisfies Record<ScoreFormat, { max: number; step: number }>;

const FALLBACK = SCALES[ScoreFormat.Point_10];

/**
 * Scores are stored and saved in the viewer's own format, so the bounds come
 * from `scoreFormat`. Falls back to 10 points until the viewer is fetched.
 */
export function scoreScale(format: ScoreFormat | null | undefined) {
  const { max, step } = (format && SCALES[format]) || FALLBACK;

  return {
    max,
    step,
    format: (score: number) =>
      score === 0
        ? "—"
        : step < 1
          ? score.toFixed(1)
          : String(Math.round(score)),
  };
}

/** A score in the viewer's format, out of 100 as the local catalog keeps it. */
export const toHundred = (
  score: number,
  format: ScoreFormat | null | undefined,
) => Math.round((score * 100) / scoreScale(format).max);

/** A score out of 100 in the viewer's format, rounded to its step. */
export function fromHundred(
  score: number,
  format: ScoreFormat | null | undefined,
) {
  const { max, step } = scoreScale(format);
  // Rounded to the step's decimals: 87 is 8.7, never 8.700000000000001.
  return Number(
    (Math.round((score * max) / 100 / step) * step).toFixed(step < 1 ? 1 : 0),
  );
}
