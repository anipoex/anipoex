import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";
import {
  ApolloClient,
  ApolloLink,
  InMemoryCache,
  Observable,
} from "@apollo/client";
import { observable } from "@legendapp/state";
import { mockClient } from "@/graphql/client.mock";
import { MediaListStatus } from "@/graphql/types.generated";
import { mockReactNative } from "@/utils/react-native.mock";

// Ids no other test file uses: observables in memory are shared by the run.
const MEDIA_ID = 4101;
const ENTRY_ID = 4102;

const date = { __typename: "FuzzyDate", year: null, month: null, day: null };
let failSave = false;
const calls: { name: string; variables: Record<string, unknown> }[] = [];
const cache = new InMemoryCache();
const client = new ApolloClient({
  cache,
  link: new ApolloLink(
    (operation) =>
      new Observable((observer) => {
        const name = operation.operationName ?? "";
        calls.push({ name, variables: operation.variables });
        if (name === "DeleteMangaTracking")
          observer.next({ data: { DeleteMediaListEntry: { deleted: true } } });
        else if (name === "MangaDetail")
          observer.next({ data: { Media: null } });
        else if (failSave)
          observer.next({ errors: [{ message: "Invalid status" }] });
        else
          observer.next({
            data: {
              SaveMediaListEntry: {
                __typename: "MediaList",
                id: ENTRY_ID,
                status: MediaListStatus.Planning,
                progress: 0,
                updatedAt: null,
                createdAt: null,
                repeat: 0,
                score: 0,
                startedAt: date,
                completedAt: date,
                notes: null,
                customLists: null,
                media: {
                  __typename: "Media",
                  id: MEDIA_ID,
                  title: {
                    __typename: "MediaTitle",
                    userPreferred: "Example",
                    english: null,
                    romaji: null,
                    native: null,
                  },
                  synonyms: [],
                  coverImage: {
                    __typename: "MediaCoverImage",
                    extraLarge: null,
                    large: null,
                    medium: null,
                    color: null,
                  },
                  genres: [],
                  status: null,
                  chapters: null,
                  mediaListEntry: null,
                },
              },
            },
          });
        observer.complete();
      }),
  ),
});

const shown = mock(
  (_label: string, _options?: { action?: { onAction: () => void } }) => {},
);
mock.module("@/components/ui/toast", () => ({
  toast: Object.assign(shown, { error() {} }),
}));
mock.module("expo-haptics", () => ({
  NotificationFeedbackType: { Success: "success", Error: "error" },
  notificationAsync: async () => {},
  selectionAsync: async () => {},
}));
mock.module("react-native", () => mockReactNative({}));
mock.module("@/graphql/client", () => mockClient({ cache, client }));
mock.module("@/state/session", () => ({
  session$: observable({ token: "token", user: { id: 1 } }),
}));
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

const { addToPlanning, planningAdds$ } = await import("./planning-adds");
const { saveTracking } = await import("../utils/save-tracking");
const { keepEdits, pendingEntries$ } = await import("./pending-entries");
const { networkAnswered, setSystem } = await import("@/state/network");

function online(on: boolean) {
  setSystem(on);
  if (on) networkAnswered();
}

/** Presses the last toast's Undo and lets its request settle. */
async function undo() {
  shown.mock.calls.at(-1)?.[1]?.action?.onAction();
  await Bun.sleep(5);
}

beforeEach(() => {
  failSave = false;
  calls.length = 0;
  shown.mockClear();
  pendingEntries$[MEDIA_ID].delete();
  online(true);
});
afterAll(() => {
  pendingEntries$[MEDIA_ID].delete();
  online(true);
});

describe("addToPlanning", () => {
  it("files it as Planning, and Undo deletes the new entry", async () => {
    const adding = addToPlanning(MEDIA_ID);
    expect(planningAdds$[MEDIA_ID].peek()).toBe(true);
    await adding;

    expect(planningAdds$[MEDIA_ID].peek()).toBeUndefined();
    expect(calls).toEqual([
      { name: "MangaDetail", variables: { id: MEDIA_ID } },
      {
        name: "SaveMangaTracking",
        variables: {
          mediaId: MEDIA_ID,
          status: MediaListStatus.Planning,
          progress: 0,
          score: 0,
        },
      },
    ]);
    expect(shown.mock.calls[0]?.[0]).toBe("Added to Planning");

    await undo();
    expect(calls[2]).toEqual({
      name: "DeleteMangaTracking",
      variables: { id: ENTRY_ID },
    });
  });

  it("ignores a second press while the first is out", async () => {
    await Promise.all([addToPlanning(MEDIA_ID), addToPlanning(MEDIA_ID)]);
    expect(calls).toHaveLength(2);
  });

  it("queues it offline, and Undo drops it unsent", async () => {
    online(false);
    await addToPlanning(MEDIA_ID);

    expect(calls).toEqual([]);
    expect(pendingEntries$[MEDIA_ID].peek()?.edits).toEqual({
      status: MediaListStatus.Planning,
    });

    await undo();
    expect(pendingEntries$[MEDIA_ID].peek()).toBeUndefined();
    expect(calls).toEqual([]);
  });

  it("undoes an offline add the queue sent meanwhile", async () => {
    online(false);
    await addToPlanning(MEDIA_ID);
    // What sending the queue does: AniList files it, the queue empties.
    online(true);
    await saveTracking(MEDIA_ID, {
      mediaId: MEDIA_ID,
      status: MediaListStatus.Planning,
      progress: 0,
      score: 0,
    });
    pendingEntries$[MEDIA_ID].delete();

    await undo();
    expect(calls.at(-1)).toEqual({
      name: "DeleteMangaTracking",
      variables: { id: ENTRY_ID },
    });
  });

  it("undoes the add, not an edit kept after it", async () => {
    await addToPlanning(MEDIA_ID);
    online(false);
    keepEdits(MEDIA_ID, ENTRY_ID, { score: 8 });

    await undo();
    expect(pendingEntries$[MEDIA_ID].peek()).toMatchObject({
      remove: true,
      entryId: ENTRY_ID,
    });
  });

  it("brings the card back with no Undo when AniList refuses it", async () => {
    failSave = true;
    await addToPlanning(MEDIA_ID);

    expect(planningAdds$[MEDIA_ID].peek()).toBeUndefined();
    expect(shown).not.toHaveBeenCalled();
    expect(pendingEntries$[MEDIA_ID].peek()).toBeUndefined();
  });
});
