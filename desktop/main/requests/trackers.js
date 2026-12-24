// The REST trackers' APIs a page can't call itself (they refuse a browser
// Origin): `definitions.ts` in src/features/trackers; a test keeps them equal.
export const TRACKER_APIS = ["https://api.mangaupdates.com/v1"];

const METHODS = new Set(["GET", "POST", "PUT", "DELETE"]);

/** Whether the main process may send this request for the app's window. */
export function trackerAllowed(url, method) {
  // As fetch will send it: `/v1/../account` leaves the API.
  const href = typeof url === "string" && URL.parse(url)?.href;
  return (
    !!href &&
    METHODS.has(method ?? "GET") &&
    TRACKER_APIS.some((api) => href.startsWith(`${api}/`))
  );
}

/**
 * Sends it as the app asked, and answers with what `trackerRequest` reads;
 * status 0 when no server answered.
 */
export async function sendTracker(url, init, fetchFn = fetch) {
  const res = await fetchFn(url, {
    method: init?.method ?? "GET",
    headers: init?.headers,
    body: init?.body,
    signal: AbortSignal.timeout(30_000),
  }).catch(() => null);
  const text = await res?.text().catch(() => null);
  if (!res || text == null) return { status: 0, retryAfter: null, text: "" };
  return {
    status: res.status,
    retryAfter: res.headers.get("Retry-After"),
    text,
  };
}
