import { afterEach, expect, mock, test } from "bun:test";
import { mockReactNative } from "@/utils/react-native.mock";

mock.module("react-native", () => mockReactNative({}));
mock.module("expo-constants", () => ({ default: { expoConfig: {} } }));
mock.module("expo-secure-store", () => ({
  getItem: () => null,
  setItemAsync: async () => {},
  deleteItemAsync: async () => {},
}));
mock.module("@/state/observable-persist", () => ({
  ObservablePersist: class {
    getTable = () => undefined;
    getMetadata = () => undefined;
    set = () => {};
    setMetadata = () => {};
    deleteTable = () => {};
    deleteMetadata = () => {};
  },
}));

const { pendingEntries$, saving$ } = await import(
  "@/features/manga/state/pending-entries"
);
const { trackerOf } = await import("@/features/trackers/registry");
const { accountOf } = await import("@/features/trackers/state/account");
const { trackerLinks$ } = await import(
  "@/features/trackers/state/tracker-links"
);
const { sendsOf } = await import("@/features/trackers/state/sends");
const { kindOf, markOf, standingLabel } = await import("./standing");

const KEY = "30002";
const account$ = accountOf("mangaupdates");
const other = () => kindOf(KEY, trackerOf("mangaupdates"));

afterEach(() => {
  pendingEntries$.set({});
  trackerLinks$.set({});
  sendsOf("mangaupdates").set({});
  account$.token.set(undefined);
  account$.user.delete();
});

test("AniList is marked by its own queue", () => {
  expect(markOf(kindOf(KEY))).toBeUndefined();
  pendingEntries$[KEY].set({ at: 1 });
  expect(markOf(kindOf(KEY))).toBe("warning");
  saving$[KEY].set(true);
  expect(markOf(kindOf(KEY))).toBeUndefined();
  saving$.set({});
  pendingEntries$[KEY].set({ at: 1, error: "Refused" });
  expect(markOf(kindOf(KEY))).toBe("destructive");
});

test("a tracker is marked once linked, by its account and sends", () => {
  expect(other()).toBeUndefined();
  trackerLinks$[KEY].mangaupdates.set("9");
  expect(other()).toBe("signed-out");
  account$.user.set({ name: "someone" });
  expect(other()).toBe("expired");
  account$.token.set("token");
  expect(other()).toBe("linked");
  sendsOf("mangaupdates")[KEY].set({ at: 1, series: "9" });
  expect(other()).toBe("waiting");
  sendsOf("mangaupdates")[KEY].error.set("Refused");
  expect(other()).toBe("failed");
  expect(standingLabel(KEY)).toBe(
    "Tracked on AniList and MangaUpdates, not sent to MangaUpdates",
  );
});

test("a series' own manga is on its site and in the local catalog", () => {
  expect(standingLabel("mangaupdates:9")).toStartWith(
    "Tracked in the local catalog and on MangaUpdates",
  );
});
