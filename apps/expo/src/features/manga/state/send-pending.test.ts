import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";
import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  Observable,
} from "@apollo/client";
import { ServerError } from "@apollo/client/errors";
import { observable } from "@legendapp/state";
import { mockClient } from "@/graphql/client.mock";
import { MediaListStatus } from "@/graphql/types.generated";
import { mockReactNative } from "@/utils/react-native.mock";
import type { ReadingSave } from "../utils/reading-save";
import type { CachedFields } from "./pending-entries";

const MEDIA_ID = 10;
const ENTRY_ID = 7;
const userId = 1;

const date = {
  __typename: "FuzzyDate" as const,
  year: null,
  month: null,
  day: null,
};
const tracking = (status: MediaListStatus) => ({
  __typename: "MediaList" as const,
  id: ENTRY_ID,
  status,
  progress: 0,
  updatedAt: null,
  createdAt: null,
  repeat: 0,
  score: 0,
  startedAt: date,
  completedAt: date,
  notes: null,
  customLists: null,
});
const base = (chapters: number | null) => ({
  __typename: "Media" as const,
  id: MEDIA_ID,
  title: {
    __typename: "MediaTitle" as const,
    userPreferred: "Example",
    english: null,
    romaji: null,
    native: null,
  },
  synonyms: [],
  coverImage: {
    __typename: "MediaCoverImage" as const,
    extraLarge: null,
    large: null,
    medium: null,
    color: null,
  },
  genres: [],
  status: null,
  chapters,
});
const detail = (status: MediaListStatus, chapters: number | null = null) => ({
  Media: {
    ...base(chapters),
    description: null,
    format: null,
    countryOfOrigin: null,
    bannerImage: null,
    weightedScore: null,
    popularity: null,
    rankings: [],
    favourites: null,
    stats: null,
    reviews: { __typename: "ReviewConnection" as const, nodes: [] },
    startDate: {
      __typename: "FuzzyDate" as const,
      year: null,
      month: null,
      day: null,
    },
    endDate: {
      __typename: "FuzzyDate" as const,
      year: null,
      month: null,
      day: null,
    },
    mediaListEntry: tracking(status),
    staff: { __typename: "StaffConnection" as const, edges: [] },
    recommendations: {
      __typename: "RecommendationConnection" as const,
      nodes: [],
    },
    relations: { __typename: "MediaConnection" as const, edges: [] },
  },
});

// What AniList answers, and what the cache showed when the save went out
let remote = detail(MediaListStatus.Planning);
let shownAtSave: unknown;
let failSave = false;
/** Runs as the next save reaches AniList, before it answers. */
let duringSave: (() => void) | undefined;
let duringDelete = () => {};
let duringRead: (() => void) | undefined;
let savedVariables: unknown;
let limitSave = false;
/** AniList takes the save, and its answer never arrives. */
let loseAnswer = false;
const calls: string[] = [];
const cache = new InMemoryCache();
const client = new ApolloClient({
  cache,
  link: new ApolloLink(
    (operation) =>
      new Observable((observer) => {
        calls.push(operation.operationName ?? "");
        if (operation.operationName === "SaveMangaTracking" && limitSave) {
          limitSave = false;
          observer.error(
            new ServerError("Too Many Requests", {
              response: new Response("", {
                status: 429,
                headers: { "Retry-After": "0.01" },
              }),
              bodyText: "",
            }),
          );
          return;
        }
        if (operation.operationName === "SaveMangaTracking" && failSave)
          observer.next({ errors: [{ message: "Invalid status" }] });
        else if (operation.operationName === "SaveMangaTracking") {
          shownAtSave = statusShown();
          savedVariables = operation.variables;
          duringSave?.();
          duringSave = undefined;
          const { status } = operation.variables as { status: MediaListStatus };
          if (loseAnswer) {
            loseAnswer = false;
            remote = detail(status);
            observer.error(new TypeError("Network request failed"));
            return;
          }
          observer.next({
            data: {
              SaveMediaListEntry: {
                ...tracking(status),
                media: {
                  ...base(null),
                  mediaListEntry: {
                    __typename: "MediaList",
                    id: ENTRY_ID,
                    status,
                    progress: 0,
                  },
                },
              },
            },
          });
        } else if (operation.operationName === "DeleteMangaTracking") {
          duringDelete();
          observer.next({ data: { DeleteMediaListEntry: { deleted: true } } });
        } else if (operation.operationName === "MangaListCounts")
          observer.next({ data: { MediaListCollection: null } });
        else {
          duringRead?.();
          duringRead = undefined;
          observer.next({ data: remote });
        }
        observer.complete();
      }),
  ),
});
const statusShown = () =>
  (cache.extract()[`MediaList:${ENTRY_ID}`] as { status?: string })?.status;

const appStateListeners: ((state: string) => void)[] = [];
mock.module("react-native", () =>
  mockReactNative({
    AppState: {
      addEventListener: (_: string, listener: (state: string) => void) => {
        appStateListeners.push(listener);
        return { remove: () => {} };
      },
    },
  }),
);
// Held so the launch test can queue a change before the launch send
let restoreCache = () => {};
const cacheRestored = new Promise<void>((resolve) => {
  restoreCache = resolve;
});
mock.module("@/graphql/client", () =>
  mockClient({ cache, client, cacheRestored }),
);
const session$ = observable({ token: "token", user: { id: userId } });
mock.module("@/state/session", () => ({ session$ }));
mock.module("@/utils/background-time", () => ({
  finishOffScreen: async () => {},
}));
mock.module("@/state/observable-persist", () => ({
  ObservablePersist: class {
    getTable() {
      return {};
    }
    set() {}
    deleteTable() {}
    getMetadata() {
      return {};
    }
    setMetadata() {}
    deleteMetadata() {}
  },
}));

const { MangaDetailDocument } = await import(
  "../graphql/manga-detail.generated"
);
const { MangaListCountsDocument } = await import(
  "../graphql/manga-list.generated"
);
const { MangaTrackingFragmentDoc } = await import(
  "../graphql/manga-fragments.generated"
);
const { cachedEntry, cachedFields, fileEdited } = await import(
  "../utils/file-entry"
);
const { toTrackingForm } = await import("../utils/tracking-form");
const { discardPending, queueEdit, queueProgress, queueRemoval, showPending } =
  await import("./queue-entry");
const {
  isWaiting,
  keepEdits,
  keepRemoval,
  pendingEntries$,
  saving$,
  waitingKeys,
} = await import("./pending-entries");
const { saveEntry, undoReading } = await import("./save-entry");
const { fetchCounts, launchSent$, sendPending } = await import(
  "./send-pending"
);
const { networkAnswered, setSystem } = await import("@/state/network");
const { settings$ } = await import("@/state/settings");
await import("./list-refresh");
// A copy: Legend changes the stored objects in place
const { mangaList, device } = structuredClone(settings$.peek());
afterAll(() => {
  settings$.mangaList.set(mangaList);
  settings$.device.listRefreshedAt.set(device.listRefreshedAt);
});

/** Queues a status the way an offline edit does: kept and shown at once. */
function queue(status: MediaListStatus) {
  keepEdits(MEDIA_ID, ENTRY_ID, { status }, cachedFields(cache, ENTRY_ID));
  fileEdited(cache, userId, MEDIA_ID, ENTRY_ID, { status });
}

beforeEach(() => {
  shownAtSave = undefined;
  failSave = false;
  remote = detail(MediaListStatus.Planning);
  duringDelete = () => {};
  calls.length = 0;
  pendingEntries$.set({});
  settings$.mangaList.refresh.onOpen.set(false);
  cache.writeQuery({
    query: MangaDetailDocument,
    variables: { id: MEDIA_ID },
    data: detail(MediaListStatus.Planning),
  });
});

// First: the launch runs once per import.
describe("at launch", () => {
  it("shows the queue, sends it, and only then fetches the counts", async () => {
    // Killed before the cache's snapshot had it: the entry shows the old value
    keepEdits(
      MEDIA_ID,
      ENTRY_ID,
      { status: MediaListStatus.Paused },
      cachedFields(cache, ENTRY_ID),
    );
    let shownAtRead: unknown;
    duringRead = () => {
      shownAtRead = statusShown();
    };
    expect(statusShown()).toBe(MediaListStatus.Planning);
    expect(launchSent$.peek()).toBe(false);

    restoreCache();
    for (let i = 0; i < 200 && !calls.includes("MangaListCounts"); i++)
      await Bun.sleep(1);

    expect(calls).toEqual([
      "MangaDetail",
      "SaveMangaTracking",
      "MangaListCounts",
    ]);
    expect(shownAtRead).toBe(MediaListStatus.Paused);
    expect(launchSent$.peek()).toBe(true);
  });

  it("shows a removal and the reader's progress again too", () => {
    keepEdits(MEDIA_ID, ENTRY_ID, { score: 8 }, cachedFields(cache, ENTRY_ID));
    pendingEntries$[MEDIA_ID].progress.set(4);
    showPending();
    expect(cachedFields(cache, ENTRY_ID)).toMatchObject({
      score: 8,
      progress: 4,
    });

    keepRemoval(MEDIA_ID, ENTRY_ID);
    showPending();
    expect(cachedEntry(cache, MEDIA_ID)).toBeNull();
  });

  it("never shows less than what the cache has read since", () => {
    queueProgress(MEDIA_ID, ENTRY_ID, { progress: 4 });
    fileEdited(cache, userId, MEDIA_ID, ENTRY_ID, { progress: 50 });
    showPending();
    expect(cachedFields(cache, ENTRY_ID)?.progress).toBe(50);
  });

  it("shows the reader's progress over an older cache", () => {
    const { progress } = cachedFields(cache, ENTRY_ID) as CachedFields;
    queueProgress(MEDIA_ID, ENTRY_ID, { progress: 4 });
    fileEdited(cache, userId, MEDIA_ID, ENTRY_ID, { progress });
    showPending();
    expect(cachedFields(cache, ENTRY_ID)?.progress).toBe(4);
  });

  it("hides the removed entry an add waits to replace, and a discard restores it", () => {
    const shown = cachedFields(cache, ENTRY_ID) as CachedFields;
    keepRemoval(MEDIA_ID, ENTRY_ID, shown);
    keepEdits(MEDIA_ID, undefined, { status: MediaListStatus.Dropped });
    showPending();
    expect(cachedEntry(cache, MEDIA_ID)).toBeNull();
    discardPending(MEDIA_ID);
    expect(cachedEntry(cache, MEDIA_ID)?.id).toBe(ENTRY_ID);
    expect(cachedFields(cache, ENTRY_ID)).toEqual(shown);
  });

  it("keeps showing an entry created elsewhere while an add waited", () => {
    keepEdits(MEDIA_ID, undefined, { status: MediaListStatus.Paused });
    queueProgress(MEDIA_ID, ENTRY_ID, { progress: 4 });
    showPending();
    expect(cachedEntry(cache, MEDIA_ID)?.id).toBe(ENTRY_ID);
    expect(statusShown()).toBe(MediaListStatus.Paused);
  });

  it("doesn't tie an add to the entry removed before it", () => {
    queueRemoval(MEDIA_ID, ENTRY_ID);
    queueEdit(MEDIA_ID, undefined, toTrackingForm(null), {
      ...toTrackingForm(null),
      status: MediaListStatus.Dropped,
    });
    showPending();
    expect(cachedEntry(cache, MEDIA_ID)).toBeNull();
  });

  it("doesn't show a change a discard couldn't take back", () => {
    const score = cachedFields(cache, ENTRY_ID)?.score;
    keepEdits(MEDIA_ID, ENTRY_ID, { score: 8 });
    showPending();
    expect(cachedFields(cache, ENTRY_ID)?.score).toBe(score);
  });

  it("leaves the media alone when its entry isn't cached", () => {
    keepEdits(
      MEDIA_ID,
      999,
      { score: 8 },
      { ...(cachedFields(cache, ENTRY_ID) as CachedFields), entryId: 999 },
    );
    showPending();
    expect(cachedEntry(cache, MEDIA_ID)?.id).toBe(ENTRY_ID);
  });

  it("skips the counts signed out or offline", async () => {
    session$.user.set(null as never);
    fetchCounts();
    session$.user.set({ id: userId });
    setSystem(false);
    try {
      fetchCounts();
      await Bun.sleep(5);
      expect(calls).toEqual([]);
    } finally {
      setSystem(true);
      networkAnswered();
      for (let i = 0; i < 200 && !calls.includes("refetch"); i++)
        await Bun.sleep(1);
    }
  });

  // The reconnect then refetches the active queries: the counts are among them
  // only once the hook takes them off cache-only.
  it("the counts are refetched with the active queries once off cache-only", async () => {
    const fetched: string[] = [];
    const apollo = new ApolloClient({
      cache: new InMemoryCache(),
      link: new ApolloLink(
        (operation) =>
          new Observable((observer) => {
            fetched.push(operation.operationName ?? "");
            observer.next({ data: { MediaListCollection: null } });
            observer.complete();
          }),
      ),
    });
    const counts = apollo.watchQuery({
      query: MangaListCountsDocument,
      variables: { userId },
      fetchPolicy: "cache-only",
    });
    const watching = counts.subscribe(() => {});
    try {
      await apollo.refetchQueries({ include: "active" });
      expect(fetched).toEqual([]);
      counts.applyOptions({ fetchPolicy: "cache-and-network" });
      await apollo.refetchQueries({ include: "active" });
      expect(fetched).toEqual(["MangaListCounts"]);
    } finally {
      watching.unsubscribe();
    }
  });
});

describe("sendPending", () => {
  it("keeps the queued change on screen while its save is out", async () => {
    remote = detail(MediaListStatus.Planning);
    queue(MediaListStatus.Paused);

    await sendPending();

    expect(shownAtSave).toBe(MediaListStatus.Paused);
    expect(statusShown()).toBe(MediaListStatus.Paused);
    expect(pendingEntries$.peek()).toEqual({});
  });

  it("caches AniList's answer when nothing is sent", async () => {
    // Already saved elsewhere, and the manga has new chapters since
    remote = detail(MediaListStatus.Paused, 12);
    queue(MediaListStatus.Paused);

    await sendPending();

    expect(shownAtSave).toBeUndefined();
    expect(
      (cache.extract()[`Media:${MEDIA_ID}`] as { chapters?: number }).chapters,
    ).toBe(12);
    expect(pendingEntries$.peek()).toEqual({});
  });

  it("passes MangaUpdates a change AniList had already taken", async () => {
    const { accountOf } = await import("@/features/trackers/state/account");
    const { sendsOf } = await import("@/features/trackers/state/sends");
    const { trackerLinks$ } = await import(
      "@/features/trackers/state/tracker-links"
    );
    const mangaupdatesAccount$ = accountOf("mangaupdates");
    const sends$ = sendsOf("mangaupdates");
    mangaupdatesAccount$.user.set({ name: "Example" });
    trackerLinks$.set({ [MEDIA_ID]: { mangaupdates: "9" } });
    cache.writeQuery({
      query: MangaDetailDocument,
      variables: { id: MEDIA_ID },
      data: detail(MediaListStatus.Current),
    });
    queue(MediaListStatus.Paused);
    remote = detail(MediaListStatus.Paused);
    await sendPending();
    expect(calls).not.toContain("SaveMangaTracking");
    expect(sends$[MEDIA_ID].peek()?.series).toBe("9");
    mangaupdatesAccount$.user.set(undefined);
    trackerLinks$.set({});
    sends$.set({});
  });

  it("keeps a change AniList's rate limit refused and sends it after the wait", async () => {
    remote = detail(MediaListStatus.Planning);
    limitSave = true;
    queue(MediaListStatus.Paused);

    await sendPending();
    expect(pendingEntries$[MEDIA_ID].peek()).toBeDefined();
    expect(pendingEntries$[MEDIA_ID].error.peek()).toBeUndefined();

    for (let i = 0; i < 200 && pendingEntries$[MEDIA_ID].peek(); i++)
      await Bun.sleep(1);
    expect(calls.filter((call) => call === "SaveMangaTracking")).toHaveLength(
      2,
    );
    expect(pendingEntries$.peek()).toEqual({});
  });
});

describe("a change made while another is out", () => {
  const { Paused, Dropped, Planning } = MediaListStatus;

  it("goes out next with no read, and the answer never covers it", async () => {
    remote = detail(Planning);
    queue(Paused);
    const shown: unknown[] = [];
    const watching = client
      .watchFragment({
        fragment: MangaTrackingFragmentDoc,
        fragmentName: "MangaTracking",
        from: `MediaList:${ENTRY_ID}`,
      })
      .subscribe(({ data }) => shown.push(data.status));
    duringSave = () => queue(Dropped);

    await sendPending();
    await Bun.sleep(1);
    watching.unsubscribe();

    expect(calls).toEqual([
      "MangaDetail",
      "SaveMangaTracking",
      "SaveMangaTracking",
    ]);
    expect([...new Set(shown)]).toEqual([Paused, Dropped]);
    expect(pendingEntries$.peek()).toEqual({});
  });

  it("goes back to what AniList took when it is discarded", async () => {
    remote = detail(Planning);
    queue(Paused);
    duringSave = () => {
      queue(Dropped);
      failSave = true;
    };

    await sendPending();
    expect(pendingEntries$[MEDIA_ID].error.peek()).toBeString();
    discardPending(MEDIA_ID);

    expect(statusShown()).toBe(Paused);
  });

  it("adds the manga again after its removal lands", async () => {
    remote = detail(Planning);
    queueRemoval(MEDIA_ID, ENTRY_ID);
    duringDelete = () =>
      queueEdit(MEDIA_ID, undefined, toTrackingForm(null), {
        ...toTrackingForm(null),
        status: Dropped,
      });

    await sendPending();

    expect(calls).toEqual([
      "MangaDetail",
      "DeleteMangaTracking",
      "SaveMangaTracking",
    ]);
    expect(statusShown()).toBe(Dropped);
    expect(pendingEntries$.peek()).toEqual({});
  });
});

describe("a change made while the entry goes away", () => {
  it("creates the entry again when it was read during its removal", async () => {
    remote = detail(MediaListStatus.Planning);
    queueRemoval(MEDIA_ID, ENTRY_ID, false);
    duringDelete = () => queueProgress(MEDIA_ID, ENTRY_ID, { progress: 12 });

    await sendPending();

    expect(calls).toEqual([
      "MangaDetail",
      "DeleteMangaTracking",
      "SaveMangaTracking",
    ]);
    expect(savedVariables).toMatchObject({
      mediaId: MEDIA_ID,
      status: MediaListStatus.Current,
      progress: 12,
    });
  });

  it("doesn't create again one deleted elsewhere", async () => {
    remote = detail(MediaListStatus.Planning);
    remote = { Media: { ...remote.Media, mediaListEntry: null as never } };
    queue(MediaListStatus.Paused);
    duringRead = () => queue(MediaListStatus.Dropped);
    await sendPending();

    expect(calls).toEqual(["MangaDetail"]);
    expect(pendingEntries$.peek()).toEqual({});
  });
});

describe("saveEntry", () => {
  const { Paused, Dropped, Planning } = MediaListStatus;
  const formOf = () => toTrackingForm(tracking(statusNow()));
  const statusNow = () => statusShown() as MediaListStatus;
  const save = (status: MediaListStatus, options?: { keepRefused: boolean }) =>
    saveEntry(
      MEDIA_ID,
      () => queueEdit(MEDIA_ID, ENTRY_ID, formOf(), { ...formOf(), status }),
      options,
    );
  const remove = () =>
    saveEntry(MEDIA_ID, () => queueRemoval(MEDIA_ID, ENTRY_ID));
  const add = () =>
    saveEntry(MEDIA_ID, () =>
      queueEdit(MEDIA_ID, undefined, toTrackingForm(null), {
        ...toTrackingForm(null),
        status: Planning,
      }),
    );
  const unlisted = () => {
    remote = detail(Planning);
    remote = { Media: { ...remote.Media, mediaListEntry: null as never } };
    client.writeQuery({
      query: MangaDetailDocument,
      variables: { id: MEDIA_ID },
      data: remote,
    });
  };

  it("keeps the change before its one request leaves, unmarked", async () => {
    remote = detail(Planning);
    let stored: unknown;
    const marks: boolean[] = [];
    duringSave = () => {
      stored = pendingEntries$[MEDIA_ID].edits.peek();
      marks.push(isWaiting(MEDIA_ID));
    };

    expect((await save(Paused)).state).toBe("sent");

    expect(stored).toEqual({ status: Paused });
    expect(marks).toEqual([false]);
    expect(calls).toEqual(["SaveMangaTracking"]);
    expect(savedVariables).toEqual({
      id: ENTRY_ID,
      mediaId: MEDIA_ID,
      status: Paused,
      progress: 0,
      score: 0,
    });
    expect(pendingEntries$.peek()).toEqual({});
    expect(saving$.peek()).toEqual({});
  });

  it("reads AniList before an add", async () => {
    unlisted();
    expect((await add()).state).toBe("sent");
    expect(calls).toEqual(["MangaDetail", "SaveMangaTracking"]);
  });

  it("isn't sent twice by the queue's own triggers", async () => {
    duringSave = () => void sendPending();
    await Promise.all([save(Paused), sendPending()]);
    expect(calls).toEqual(["SaveMangaTracking"]);
  });

  it("sends nothing when nothing changed", async () => {
    expect((await save(statusNow())).state).toBe("sent");
    expect(calls).toEqual([]);
  });

  it("sends three quick changes in two requests, the last one winning", async () => {
    const later: Promise<unknown>[] = [];
    duringSave = () => later.push(save(Dropped), save(Planning));
    await save(Paused);
    await Promise.all(later);
    expect(calls).toEqual(["SaveMangaTracking", "SaveMangaTracking"]);
    expect(statusShown()).toBe(Planning);
    expect(pendingEntries$.peek()).toEqual({});
  });

  it("puts back AniList's value when it is refused", async () => {
    const before = statusShown();
    failSave = true;
    expect((await save(Paused)).state).toBe("refused");
    expect(statusShown()).toBe(before as string);
    expect(pendingEntries$.peek()).toEqual({});
    expect(saving$.peek()).toEqual({});
  });

  it("keeps a refused one for the reader, or over a change that waited", async () => {
    failSave = true;
    await save(Paused, { keepRefused: true });
    expect(pendingEntries$[MEDIA_ID].error.peek()).toBeString();
    expect(waitingKeys()).toEqual([String(MEDIA_ID)]);

    await save(Dropped);
    expect(pendingEntries$[MEDIA_ID].edits.peek()).toEqual({ status: Dropped });
    expect(pendingEntries$[MEDIA_ID].error.peek()).toBeString();
  });

  it("keeps it unsent while offline", async () => {
    setSystem(false);
    expect((await save(Paused)).state).toBe("kept");
    expect(calls).toEqual([]);
    expect(waitingKeys()).toEqual([String(MEDIA_ID)]);
    setSystem(true);
    networkAnswered();
  });

  it("waits out AniList's rate limit, then goes out by itself", async () => {
    remote = detail(Planning);
    limitSave = true;
    expect((await save(Paused)).state).toBe("kept");
    expect(waitingKeys()).toEqual([String(MEDIA_ID)]);
    // Another save during the wait sends nothing either.
    expect((await save(Dropped)).state).toBe("kept");
    expect(calls).toEqual(["SaveMangaTracking"]);

    await Bun.sleep(30);
    expect(pendingEntries$.peek()).toEqual({});
    expect(statusShown()).toBe(Dropped);
  });

  it("doesn't save again what landed with its answer lost", async () => {
    loseAnswer = true;
    expect((await save(Paused)).state).toBe("kept");
    await sendPending();
    expect(calls).toEqual(["SaveMangaTracking", "MangaDetail"]);
    expect(pendingEntries$.peek()).toEqual({});
    expect(statusShown()).toBe(Paused);
  });

  it("doesn't add again what landed with its answer lost", async () => {
    unlisted();
    loseAnswer = true;
    expect((await add()).state).toBe("kept");
    await sendPending();
    expect(calls).toEqual(["MangaDetail", "SaveMangaTracking", "MangaDetail"]);
    expect(pendingEntries$.peek()).toEqual({});
  });

  it("keeps the reader's progress when an edit is refused with it", async () => {
    failSave = true;
    const reading = saveEntry(
      MEDIA_ID,
      () => queueProgress(MEDIA_ID, ENTRY_ID, { progress: 11 }),
      { keepRefused: true },
    );
    await Promise.all([reading, save(Paused)]);
    expect(pendingEntries$[MEDIA_ID].peek()).toMatchObject({ progress: 11 });
    expect(pendingEntries$[MEDIA_ID].error.peek()).toBeString();
  });

  describe("undoReading", () => {
    const reading = (progress: number): ReadingSave => ({
      before: formOf(),
      after: { ...formOf(), progress },
      changes: [],
      listed: true,
    });

    it("sends the old progress back over a sent one", async () => {
      const result = reading(11);
      fileEdited(cache, userId, MEDIA_ID, ENTRY_ID, { progress: 11 });
      expect(await undoReading(MEDIA_ID, result)).toBe(true);
      expect(calls).toEqual(["SaveMangaTracking"]);
      expect(savedVariables).toMatchObject({ progress: 0 });
    });

    it("drops a kept one unsent, refused or not", async () => {
      const result = reading(11);
      const kept = queueProgress(MEDIA_ID, ENTRY_ID, result.after);
      pendingEntries$[MEDIA_ID].error.set("Refused");
      expect(await undoReading(MEDIA_ID, result, kept)).toBe(true);
      expect(calls).toEqual([]);
      expect(pendingEntries$.peek()).toEqual({});
    });

    it("never lowers what another device read since", async () => {
      const result = reading(11);
      const kept = queueProgress(MEDIA_ID, ENTRY_ID, result.after);
      pendingEntries$.set({});
      fileEdited(cache, userId, MEDIA_ID, ENTRY_ID, { progress: 30 });
      expect(await undoReading(MEDIA_ID, result, kept)).toBe(true);
      expect(calls).toEqual([]);
    });

    it("removes the entry an add created", async () => {
      await undoReading(MEDIA_ID, { ...reading(11), listed: false });
      expect(calls).toEqual(["DeleteMangaTracking"]);
    });
  });

  it("removes at once, with one request", async () => {
    const removing = remove();
    expect(cachedEntry(cache, MEDIA_ID)).toBeNull();
    expect((await removing).state).toBe("sent");
    expect(calls).toEqual(["DeleteMangaTracking"]);
  });

  it("removes one just saved, in that order", async () => {
    let removing: Promise<unknown> | undefined;
    duringSave = () => {
      removing = remove();
    };
    await save(Paused);
    await removing;
    expect(calls).toEqual(["SaveMangaTracking", "DeleteMangaTracking"]);
    expect(cachedEntry(cache, MEDIA_ID)).toBeNull();
  });
});

describe("on reconnect", () => {
  spyOn(client, "refetchQueries").mockImplementation((() => {
    calls.push("refetch");
    return Promise.resolve([]);
  }) as never);

  async function reconnect() {
    setSystem(false);
    setSystem(true);
    networkAnswered();
    for (let i = 0; i < 200 && !calls.includes("refetch"); i++)
      await Bun.sleep(1);
  }

  it("refetches only once the queue is sent", async () => {
    remote = detail(MediaListStatus.Planning);
    queue(MediaListStatus.Paused);

    await reconnect();

    expect(calls).toEqual(["MangaDetail", "SaveMangaTracking", "refetch"]);
  });

  it("refetches at once with nothing queued", async () => {
    await reconnect();

    expect(calls).toEqual(["refetch"]);
  });

  it("still refetches when the send fails", async () => {
    remote = detail(MediaListStatus.Planning);
    failSave = true;
    queue(MediaListStatus.Paused);

    await reconnect();

    expect(calls).toEqual(["MangaDetail", "SaveMangaTracking", "refetch"]);
    expect(pendingEntries$[MEDIA_ID].error.peek()).toBeString();
  });
});

describe("on return to the app", () => {
  async function returnToApp(until: string) {
    for (const listener of appStateListeners) listener("active");
    for (let i = 0; i < 200 && !calls.includes(until); i++) await Bun.sleep(1);
  }

  it("refetches the counts only once the queue is sent", async () => {
    remote = detail(MediaListStatus.Planning);
    queue(MediaListStatus.Paused);

    await returnToApp("refetch");

    expect(calls).toEqual(["MangaDetail", "SaveMangaTracking", "refetch"]);
  });

  it("leaves the counts to the reconnect while offline", async () => {
    queue(MediaListStatus.Paused);
    setSystem(false);
    try {
      await returnToApp("refetch");

      expect(calls).toEqual([]);
    } finally {
      setSystem(true);
      networkAnswered();
      for (let i = 0; i < 200 && !calls.includes("refetch"); i++)
        await Bun.sleep(1);
    }
  });

  it("refreshes a stale list only once the queue is sent", async () => {
    settings$.mangaList.refresh.set({ onOpen: true, minutes: 1 });
    settings$.device.listRefreshedAt.set(0);
    remote = detail(MediaListStatus.Planning);
    queue(MediaListStatus.Paused);

    await returnToApp("MangaList");

    expect(calls.filter((call) => call !== "refetch")).toEqual([
      "MangaDetail",
      "SaveMangaTracking",
      "MangaList",
    ]);
  });
});
