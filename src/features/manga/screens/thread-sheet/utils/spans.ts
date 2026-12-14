import type { Span } from "@/features/manga/utils/anilist-markdown";

/** A hidden spoiler run shows as this one word. */
export const SPOILER = "Spoiler";

/** The spans to draw: each run of hidden spoiler text becomes one marker. */
export function visibleSpans(spans: Span[], revealed: boolean): Span[] {
  if (revealed) return spans;
  return spans.flatMap((span, i) =>
    !span.spoiler
      ? [span]
      : spans[i - 1]?.spoiler
        ? []
        : [{ text: SPOILER, spoiler: true }],
  );
}
