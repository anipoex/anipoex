import type { AutoBadKind, ProviderProbe, ResultKind } from "./msu";

/** Whole chapters unread: a .5 release isn't one, so the gap is floored. */
export function unreadChapters(read: number, latest: number): number {
  return Math.max(0, Math.floor(latest - read));
}

/**
 * The newest whole chapter a source can be read to in order from `read`: its
 * first gap past `read` stops it. Progress is a whole chapter, so 42 and 42.5
 * reach the same.
 */
export function reachOf(
  probe: Pick<ProviderProbe, "latest" | "gaps">,
  read: number,
): number {
  const gap = Math.min(...(probe.gaps ?? []).filter((n) => n > read));
  return Math.min(Math.floor(probe.latest), gap - 1);
}

/** Whole chapters past `read` the source can be read to in order. */
export const unreadInOrder = (
  probe: Pick<ProviderProbe, "latest" | "gaps">,
  read: number,
) => unreadChapters(read, reachOf(probe, read));

export function classify(
  read: number,
  latest: number,
  count: number,
  errored: boolean,
  gap: number,
): ResultKind {
  if (errored) return "error-found";
  if (count === 0) return "not-matched";
  if (read > 0 && read - latest >= gap) return "outdated";
  return unreadChapters(read, latest) > 0 ? "new" : "up-to-date";
}

export function isBadKind(kind: ResultKind): kind is AutoBadKind {
  return (
    kind === "not-matched" || kind === "error-found" || kind === "outdated"
  );
}
