import { afterEach, describe, expect, it, jest, mock } from "bun:test";

mock.module("expo-constants", () => ({ default: { expoConfig: {} } }));

const {
  resetTrackerRequests,
  retryDelay,
  trackerRequest,
  TrackerAuthError,
  TrackerBusyError,
  TrackerError,
} = await import("./request");
type TrackerDefinition = import("../definitions").TrackerDefinition;

const tracker = (minIntervalMs?: number): TrackerDefinition => ({
  id: "mangaupdates",
  name: "Tracker A",
  api: "https://api.example.test/v1",
  site: "https://example.test",
  mangaUrl: (mangaId) => `https://example.test/series/${mangaId}`,
  minIntervalMs,
});

type Call = { url: string; init: RequestInit; at: number };

function fakeFetch(answers: Response[]) {
  const calls: Call[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init, at: Date.now() });
    return answers.shift() ?? new Response("{}");
  }) as unknown as typeof fetch;
  return { calls, fetchFn };
}

afterEach(() => {
  jest.useRealTimers();
  resetTrackerRequests();
});

/** Bun's fake timers have no async advance: step, letting promises run. */
async function advance(ms: number) {
  for (let left = ms; left > 0; left -= 100) {
    jest.advanceTimersByTime(Math.min(100, left));
    for (let i = 0; i < 10; i++) await Promise.resolve();
  }
}

describe("trackerRequest", () => {
  it("names the app and sends a JSON body", async () => {
    const { calls, fetchFn } = fakeFetch([new Response('{"ok":true}')]);
    const res = await trackerRequest(
      tracker(),
      "/series/search",
      { method: "POST", body: { search: "Example" } },
      fetchFn,
    );
    expect(res).toEqual({ ok: true });
    const [call] = calls;
    expect(call?.url).toBe("https://api.example.test/v1/series/search");
    expect(call?.init.method).toBe("POST");
    expect(call?.init.body).toBe('{"search":"Example"}');
    const headers = call?.init.headers as Record<string, string>;
    expect(headers["User-Agent"]).toMatch(
      /^anipoex\/\S+ \(\+https:\/\/github\.com\/anipoex\/anipoex\)$/,
    );
    expect(headers["Content-Type"]).toBe("application/json");
  });

  it("spaces requests by the tracker's limit", async () => {
    const { calls, fetchFn } = fakeFetch([]);
    const spaced = tracker(80);
    await Promise.all([
      trackerRequest(spaced, "/a", {}, fetchFn),
      trackerRequest(spaced, "/b", {}, fetchFn),
    ]);
    const [a, b] = calls;
    expect((b?.at ?? 0) - (a?.at ?? 0)).toBeGreaterThanOrEqual(75);
  });

  it("waits out Retry-After once, then gives up", async () => {
    jest.useFakeTimers();
    const busy = () =>
      new Response("", { status: 429, headers: { "Retry-After": "7" } });
    const { calls, fetchFn } = fakeFetch([busy(), busy()]);
    const request = trackerRequest(tracker(0), "/series/1", {}, fetchFn);
    let failure: unknown;
    request.catch((e) => {
      failure = e;
    });
    await advance(6_900);
    expect(calls).toHaveLength(1);
    await advance(200);
    expect(calls).toHaveLength(2);
    await request.catch(() => {});
    expect(failure).toBeInstanceOf(TrackerBusyError);
  });

  it("reads Retry-After as seconds or a date, at least 5 s", () => {
    expect(retryDelay("7")).toBe(7_000);
    expect(retryDelay("0")).toBe(5_000);
    expect(retryDelay(null)).toBe(5_000);
    const now = Date.parse("2026-12-17T10:00:00Z");
    expect(retryDelay("Thu, 17 Dec 2026 10:00:30 GMT", now)).toBe(30_000);
    expect(retryDelay("soon", now)).toBe(5_000);
  });

  it("fails at once when asked to wait for minutes", async () => {
    const { calls, fetchFn } = fakeFetch([
      new Response("", { status: 503, headers: { "Retry-After": "600" } }),
    ]);
    await expect(
      trackerRequest(tracker(0), "/series/1", {}, fetchFn),
    ).rejects.toBeInstanceOf(TrackerBusyError);
    expect(calls).toHaveLength(1);
  });

  it("fails on any other error answer, with its status", async () => {
    const { fetchFn } = fakeFetch([new Response("", { status: 404 })]);
    const failure = await trackerRequest<never>(
      tracker(),
      "/series/1",
      {},
      fetchFn,
    ).catch((e) => e);
    expect(failure).toBeInstanceOf(TrackerError);
    expect(failure.status).toBe(404);
    expect(failure.message).toBe("Tracker A answered 404");
  });

  it("sends the token, and reads an empty answer as nothing", async () => {
    const { calls, fetchFn } = fakeFetch([new Response("")]);
    const res = await trackerRequest(
      tracker(),
      "/series/1/rating",
      { method: "DELETE", token: "token-1" },
      fetchFn,
    );
    expect(res).toBeUndefined();
    expect(calls[0]?.init.method).toBe("DELETE");
    const headers = calls[0]?.init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer token-1");
  });

  it("waits out a 412, the site's delay between updates", async () => {
    jest.useFakeTimers();
    const { calls, fetchFn } = fakeFetch([new Response("", { status: 412 })]);
    const request = trackerRequest(
      tracker(0),
      "/lists/series/update",
      { method: "POST", body: [] },
      fetchFn,
    );
    await advance(4_900);
    expect(calls).toHaveLength(1);
    await advance(200);
    expect(calls).toHaveLength(2);
    expect(await request).toEqual({});
  });

  it("fails once on a 401, without what was sent", async () => {
    const { calls, fetchFn } = fakeFetch([
      new Response('{"reason":"secret-1"}', { status: 401 }),
    ]);
    const failure = await trackerRequest<never>(
      tracker(0),
      "/account/login",
      { method: "PUT", body: { password: "secret-1" }, token: "token-1" },
      fetchFn,
    ).catch((e) => e);
    expect(failure).toBeInstanceOf(TrackerAuthError);
    expect(failure.message).not.toMatch(/secret-1|token-1/);
    expect(calls).toHaveLength(1);
  });
});
