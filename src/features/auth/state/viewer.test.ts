import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";
import { ServerError, ServerParseError } from "@apollo/client/errors";
import { observable } from "@legendapp/state";
import { mockClient } from "@/graphql/client.mock";
import { NetworkError } from "@/graphql/utils";
import { setSystem } from "@/state/network";
import { mockReactNative } from "@/utils/react-native.mock";

const VIEWER = {
  id: 7,
  name: "Viewer",
  avatar: null,
  options: { titleLanguage: "ENGLISH" },
  mediaListOptions: { scoreFormat: "POINT_100" },
};

/** Each Viewer query, held until the test answers it. */
const asked: {
  resolve: (data: unknown) => void;
  reject: (error: unknown) => void;
}[] = [];
const query = () =>
  new Promise((resolve, reject) => asked.push({ resolve, reject }));

mock.module("@/utils/desktop", () => ({ desktop: undefined }));
mock.module("expo-web-browser", () => ({ openAuthSessionAsync: mock() }));
mock.module("expo-constants", () => ({ default: { expoConfig: {} } }));
mock.module("react-native", () => mockReactNative({}));
mock.module("@/graphql/client", () =>
  mockClient({ client: { query: () => query() } }),
);
const session$ = observable({
  token: "a" as string | undefined,
  user: undefined as
    | { id: number; scoreFormat?: string | null; titleLanguage?: string }
    | undefined,
});
mock.module("@/state/session", () => ({ session$ }));

// The tracker reads these at import, and anilist.test needs them in the module
process.env.EXPO_PUBLIC_ANILIST_AUTHORIZE_URL =
  "https://example.com/oauth/authorize";
process.env.EXPO_PUBLIC_ANILIST_CLIENT_ID_NATIVE = "1";
const { loadViewer, refreshViewer, viewer$ } = await import("./viewer");

const answer = (data: unknown = { Viewer: VIEWER }) =>
  asked.shift()?.resolve({ data });
const fail = (error: unknown) => asked.shift()?.reject(error);
const settle = () => new Promise((r) => setTimeout(r, 0));
const reconnect = async () => {
  setSystem(false);
  setSystem(true);
  // Coming back also needs AniList to answer
  const { networkAnswered } = await import("@/state/network");
  networkAnswered();
};

beforeEach(async () => {
  // Ends any load a test left open before the next one starts
  while (asked.length) answer();
  await settle();
  session$.token.set("a");
  session$.user.set(undefined);
  viewer$.failed.set(undefined);
});
afterAll(() => {
  setSystem(true);
  // Its reconnect listener is global: other files' reconnects must not load
  (
    globalThis as { __networkState?: { listeners: Set<() => void> } }
  ).__networkState?.listeners.delete(refreshViewer);
});

describe("loadViewer", () => {
  it("marks a failure, then clears it and sets the user on success", async () => {
    const first = loadViewer();
    fail(new NetworkError("Network request failed"));
    await expect(first).rejects.toThrow();
    expect(viewer$.failed.peek()).toBe("unreachable");

    const second = loadViewer();
    answer();
    await second;
    expect(viewer$.failed.peek()).toBeUndefined();
    expect(session$.user.peek()?.id).toBe(7);
  });

  it("tells a refused token from a missing answer", async () => {
    const load = loadViewer();
    fail(
      new ServerError("Invalid token", {
        response: new Response(null, { status: 401 }),
        bodyText: "",
      }),
    );
    await expect(load).rejects.toThrow();
    expect(viewer$.failed.peek()).toBe("refused");
  });

  it("reads a block page or a reply that isn't AniList's as unreachable", async () => {
    for (const error of [
      new ServerError("Forbidden", {
        response: new Response(null, { status: 403 }),
        bodyText: "<html>",
      }),
      new ServerParseError(new SyntaxError("Unexpected token <"), {
        response: new Response(null, { status: 200 }),
        bodyText: "<html>",
      }),
    ]) {
      const load = loadViewer();
      fail(error);
      await expect(load).rejects.toThrow();
      expect(viewer$.failed.peek()).toBe("unreachable");
    }
  });

  it("shares one query between calls at once", async () => {
    const a = loadViewer();
    const b = loadViewer();
    expect(asked).toHaveLength(1);
    answer();
    await Promise.all([a, b]);
  });

  it("drops an answer that lands after a sign-out", async () => {
    const load = loadViewer();
    session$.token.set(undefined);
    answer();
    await load;
    expect(session$.user.peek()).toBeUndefined();
    expect(viewer$.loading.peek()).toBe(false);
  });

  it("asks again for a new account instead of reusing the old load", async () => {
    const old = loadViewer();
    session$.token.set("b");
    const next = loadViewer();
    expect(asked).toHaveLength(2);
    answer({ Viewer: { ...VIEWER, id: 1 } });
    answer();
    await Promise.all([old, next]);
    expect(session$.user.peek()?.id).toBe(7);
  });

  it("forgets a failure when the token changes", async () => {
    const load = loadViewer();
    fail(new NetworkError("Network request failed"));
    await expect(load).rejects.toThrow();
    session$.token.set(undefined);
    expect(viewer$.failed.peek()).toBeUndefined();
  });
});

describe("refreshViewer", () => {
  it("does nothing signed out or with a complete viewer", () => {
    session$.token.set(undefined);
    refreshViewer();
    session$.token.set("a");
    session$.user.set({
      id: 7,
      scoreFormat: "POINT_100",
      titleLanguage: "ENGLISH",
    });
    refreshViewer();
    expect(asked).toHaveLength(0);
  });

  it("fills in a title language the persisted viewer lacks", async () => {
    session$.user.set({ id: 7, scoreFormat: "POINT_100" });
    refreshViewer();
    expect(asked).toHaveLength(1);
    answer();
    await settle();
    expect(session$.user.peek()?.titleLanguage).toBe("ENGLISH");
  });

  it("loads once when the connection comes back", async () => {
    await reconnect();
    expect(asked).toHaveLength(1);
  });

  it("leaves a refused token alone when the connection comes back", async () => {
    viewer$.failed.set("refused");
    await reconnect();
    expect(asked).toHaveLength(0);
  });
});
