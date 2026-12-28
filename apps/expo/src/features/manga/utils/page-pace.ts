/** Pages a list loads by itself in a minute before its footer asks for a tap. */
export const PAGE_BUDGET = 5;
const MINUTE = 60_000;

/**
 * Whether a page may load now, given when the last ones did: a tap always may.
 * A fling through hundreds of rows would otherwise spend AniList's shared 30.
 */
export function pace(stamps: number[], now: number, tapped: boolean) {
  const recent = stamps.filter((at) => now - at < MINUTE);
  const go = tapped || recent.length < PAGE_BUDGET;
  return { go, stamps: go ? [...recent, now] : recent };
}
