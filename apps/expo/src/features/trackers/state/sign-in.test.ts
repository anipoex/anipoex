import { afterAll, beforeEach, expect, it, mock } from "bun:test";
import { mockReactNative } from "@/utils/react-native.mock";

mock.module("react-native", () => mockReactNative({}));
mock.module("expo-constants", () => ({ default: { expoConfig: {} } }));
const secure = new Map<string, string>();
mock.module("expo-secure-store", () => ({
  getItem: (key: string) => secure.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    secure.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    secure.delete(key);
  },
}));
const tables: Record<string, unknown> = {};
mock.module("./observable-persist", () => ({
  ObservablePersist: class {
    getTable = (name: string) => tables[name];
    getMetadata = () => undefined;
    set = (name: string, changes: { valueAtPath: unknown }[]) => {
      tables[name] = changes.at(-1)?.valueAtPath;
    };
    setMetadata = () => {};
    deleteTable = () => {};
    deleteMetadata = () => {};
  },
}));

const { accountOf } = await import("./account");
const mangaupdatesAccount$ = accountOf("mangaupdates");
const { signIn, signOut } = await import("./sign-in");
const { TrackerAuthError, resetTrackerRequests } = await import(
  "../utils/request"
);

let calls: { path: string; init: RequestInit }[] = [];
const answering = (...answers: (Response | Error)[]) =>
  (async (url: string, init: RequestInit) => {
    calls.push({ path: new URL(url).pathname, init });
    const answer = answers.shift();
    if (!answer || answer instanceof Error)
      throw answer ?? new Error("Unexpected request");
    return answer;
  }) as unknown as typeof fetch;
const loggedIn = () =>
  Response.json({ status: "success", context: { session_token: "token-1" } });
const settle = () => new Promise((done) => setTimeout(done, 5));

beforeEach(() => {
  calls = [];
  resetTrackerRequests();
  mangaupdatesAccount$.token.set(undefined);
  mangaupdatesAccount$.user.set(undefined);
});
afterAll(resetTrackerRequests);

it("keeps the token and the profile's name, never the password", async () => {
  await signIn(
    "mangaupdates",
    "typed",
    "password-1",
    answering(loggedIn(), Response.json({ username: "Example" })),
  );
  await settle();
  expect(calls.map((c) => c.path)).toEqual([
    "/v1/account/login",
    "/v1/account/profile",
  ]);
  expect(calls[0]?.init.method).toBe("PUT");
  expect(mangaupdatesAccount$.token.peek()).toBe("token-1");
  expect(mangaupdatesAccount$.user.peek()).toEqual({ name: "Example" });
  expect([...secure.values()]).toEqual(["token-1"]);
  expect(JSON.stringify(tables)).not.toMatch(/password-1|token-1/);
});

it("keeps nothing after a wrong password", async () => {
  const failure = await signIn(
    "mangaupdates",
    "typed",
    "password-1",
    answering(new Response("", { status: 401 })),
  ).catch((e) => e);
  expect(failure).toBeInstanceOf(TrackerAuthError);
  expect(String(failure)).not.toContain("password-1");
  expect(mangaupdatesAccount$.token.peek()).toBeUndefined();
  expect(mangaupdatesAccount$.user.peek()).toBeUndefined();
});

it("drops what waited for another account, and keeps its own", async () => {
  const { sendsOf } = await import("./sends");
  const sends$ = sendsOf("mangaupdates");
  const session = () =>
    answering(loggedIn(), Response.json({ username: "Example" }));
  const waiting = { "local:7": { at: 1, series: "9" } };
  mangaupdatesAccount$.user.set({ name: "example" });
  sends$.set(structuredClone(waiting));
  await signIn("mangaupdates", "typed", "password-1", session());
  expect(sends$.peek()).toEqual(waiting);
  mangaupdatesAccount$.user.set({ name: "Someone" });
  await signIn("mangaupdates", "typed", "password-1", session());
  expect(sends$.peek()).toEqual({});
});

it("fails when the answer has no token", async () => {
  await expect(
    signIn("mangaupdates", "typed", "password-1", answering(Response.json({}))),
  ).rejects.toThrow("MangaUpdates sent no session");
});

it("keeps the sign-in when the profile can't be read", async () => {
  await signIn(
    "mangaupdates",
    "typed",
    "password-1",
    answering(loggedIn(), new Response("", { status: 500 })),
  );
  expect(mangaupdatesAccount$.token.peek()).toBe("token-1");
  expect(mangaupdatesAccount$.user.peek()).toEqual({ name: "typed" });
});

it("ends a sign-in that a sign-out overtook", async () => {
  const fetchFn = answering(
    loggedIn(),
    Response.json({ username: "Example" }),
    new Response(""),
  );
  const signingIn = signIn("mangaupdates", "typed", "password-1", fetchFn);
  signOut("mangaupdates", fetchFn);
  await expect(signingIn).rejects.toThrow("Signed out");
  // The logout waits for the tracker's spacing between requests.
  while (calls.length < 3) await settle();
  expect(mangaupdatesAccount$.token.peek()).toBeUndefined();
  expect(mangaupdatesAccount$.user.peek()).toBeUndefined();
  expect(calls.at(-1)?.path).toBe("/v1/account/logout");
});

it("signs out at once, even if the site doesn't answer", async () => {
  mangaupdatesAccount$.token.set("token-1");
  mangaupdatesAccount$.user.set({ name: "Example" });
  signOut("mangaupdates", answering(new Error("offline")));
  expect(mangaupdatesAccount$.token.peek()).toBeUndefined();
  expect(mangaupdatesAccount$.user.peek()).toBeUndefined();
  await settle();
  expect(secure.size).toBe(0);
  expect(calls[0]?.path).toBe("/v1/account/logout");
  expect(calls[0]?.init.headers).toMatchObject({
    Authorization: "Bearer token-1",
  });
});

it("asks nothing of the site when not signed in", async () => {
  signOut("mangaupdates", answering());
  await settle();
  expect(calls).toHaveLength(0);
});
