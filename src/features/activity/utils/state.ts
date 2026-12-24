import { downloadQueue$ } from "@/features/downloads";

/** Whether a download is left to run: queued or running, not only failed or paused ones. */
export const downloadsPending = () =>
  Object.values(downloadQueue$.get()).some(
    (d) => d.state === "queued" || d.state === "running",
  );

export const split = (ids: string) => (ids ? ids.split(",") : []);

/**
 * A segmented row's place reduced to its corners (first, middle, last, only),
 * so a row re-renders only when its corners change, not on every shift.
 */
export function corners(i: number, n: number) {
  if (n === 1) return { index: 0, count: 1 };
  if (i === 0) return { index: 0, count: 2 };
  return i === n - 1 ? { index: 1, count: 2 } : { index: 1, count: 3 };
}
