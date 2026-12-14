let region: HTMLElement | undefined;
// Said together: a second message in the same tick replaced the first.
let queued: string[] = [];

/** react-native-web's `announceForAccessibility` does nothing: a live region. */
export function announce(message: string) {
  if (!region) {
    region = document.createElement("div");
    region.setAttribute("aria-live", "polite");
    region.style.cssText =
      "position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)";
    document.body.append(region);
  }
  const live = region;
  queued.push(message);
  if (queued.length > 1) return;
  live.textContent = "";
  // Read only as a change: a region filled as it's created says nothing
  setTimeout(() => {
    live.textContent = queued.join(". ");
    queued = [];
  }, 100);
}
