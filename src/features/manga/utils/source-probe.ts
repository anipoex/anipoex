import { MAX_GAPS, type ProviderProbe } from "./msu";
import type { Chapter } from "./to-chapters";

/**
 * Chapters a source answered, numbered with `offset` taken off, no match, or
 * what its search or fetch threw.
 */
export type ProbeRead =
  | { chapters: Chapter[]; offset: number; unsure?: true }
  | "no-match"
  | { error: unknown };

export function toProbe(
  source: { id: string; name: string },
  read: ProbeRead,
  now: number,
): ProviderProbe {
  const counted = typeof read === "object" && "chapters" in read && read;
  const chapters = counted ? counted.chapters : [];
  const failed = typeof read === "object" && "error" in read;
  const numbers = chapters.map((c) => c.number);
  const latest = Math.max(0, ...numbers);
  const gaps = chapterGaps(numbers, latest);
  return {
    provider: source.id,
    providerName: source.name,
    latest,
    count: chapters.length,
    matched: chapters.length > 0,
    errored: failed,
    ...(gaps.length > 0 && { gaps }),
    ...(counted && chapters.length > 0 && { offset: counted.offset }),
    ...(counted && chapters.length > 0 && counted.unsure && { unsure: true }),
    ...(failed && {
      error:
        read.error instanceof Error ? read.error.message : String(read.error),
    }),
    updatedAt: now,
  };
}

/**
 * Whole numbers from 1 to `latest` no chapter covers (12.5 covers 12), newest
 * first, at most `MAX_GAPS`.
 */
export function chapterGaps(numbers: number[], latest: number): number[] {
  const covered = new Set(numbers.map(Math.floor));
  const gaps: number[] = [];
  for (let n = Math.floor(latest); n >= 1 && gaps.length < MAX_GAPS; n--)
    if (!covered.has(n)) gaps.push(n);
  return gaps;
}
