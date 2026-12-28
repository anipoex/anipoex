export const NOTICE_DELAY_MS = 3000;

/** The notice for a connection change, or undefined when it stays quiet. */
export function noticeText(
  online: boolean,
  announced: boolean,
  pending: number,
): string | undefined {
  if (!online)
    return announced
      ? undefined
      : "You're offline · Changes stay on this device";
  if (!pending) return "Back online";
  return `Back online · Sending ${pending} ${pending === 1 ? "change" : "changes"}`;
}

/**
 * The handler takes the pending count at the change, not at the notice: a
 * reconnect flush empties the queue before `delay` ends.
 */
export function debounceNotice(
  takeAnnounced: () => boolean,
  show: (text: string) => void,
  delay = NOTICE_DELAY_MS,
) {
  let settled: boolean | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last: boolean | undefined;
  return (online: boolean, pending: number) => {
    if (online === last) return;
    last = online;
    clearTimeout(timer);
    if (settled === undefined) {
      settled = online;
      return;
    }
    timer = setTimeout(() => {
      const announced = takeAnnounced();
      if (online === settled) return;
      settled = online;
      const text = noticeText(online, announced, pending);
      if (text) show(text);
    }, delay);
  };
}
