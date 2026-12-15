const SPOKEN: Record<string, string> = {
  m: "minute",
  h: "hour",
  d: "day",
  w: "week",
  mo: "month",
  y: "year",
};

/**
 * How long ago `createdAt` (in seconds, as AniList gives it) was: `short` to
 * show ("5m ago"), `spoken` for a screen reader ("5 minutes ago").
 */
export function timeAgo(createdAt: number, now = Date.now()) {
  const minutes = Math.floor((now / 1000 - createdAt) / 60);
  if (minutes < 1) return { short: "just now", spoken: "just now" };
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const [count, unit] =
    minutes < 60
      ? [minutes, "m"]
      : hours < 24
        ? [hours, "h"]
        : days < 7
          ? [days, "d"]
          : days < 30
            ? [Math.floor(days / 7), "w"]
            : days < 365
              ? [Math.max(1, Math.floor(days / (365 / 12))), "mo"]
              : [Math.floor(days / 365), "y"];
  return {
    short: `${count}${unit} ago`,
    spoken: `${count} ${SPOKEN[unit]}${count === 1 ? "" : "s"} ago`,
  };
}
