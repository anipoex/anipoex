import { describe, expect, it } from "bun:test";
import { MediaListStatus } from "@/graphql/types.generated";
import { parseProgress } from "./files";
import { applyRemove, applySave, undoSave } from "./save";

const doc = () => ({
  ...parseProgress(""),
  manga: {
    "7": {
      status: "CURRENT",
      progress: 3,
      score: 70,
      notes: "from the other app",
      updatedAt: 100,
    },
  },
});

describe("applySave", () => {
  it("saves over a moved key's tombstone as a live entry", () => {
    const moved = {
      ...parseProgress(""),
      manga: { "mangaupdates:9": { updatedAt: 1, deletedAt: 1, movedTo: "3" } },
    };
    const next = applySave(
      moved,
      "mangaupdates:9",
      { progress: 2, score: 0 },
      5,
    );
    expect(next.manga["mangaupdates:9"]).toEqual({
      status: MediaListStatus.Current,
      progress: 2,
      updatedAt: 5,
      revives: 1,
      trackers: { mangaupdates: "9" },
    });
    expect(applyRemove(moved, "mangaupdates:9", 5)).toBe(moved);
  });

  it("saves the fields and keeps the ones it doesn't set", () => {
    const next = applySave(
      doc(),
      "7",
      {
        status: MediaListStatus.Paused,
        progress: 4,
        score: 85,
        startedAt: { year: 2026, month: 12, day: 3 },
        customLists: ["Favorites"],
      },
      200,
    );
    expect(next.manga["7"]).toEqual({
      status: "PAUSED",
      progress: 4,
      score: 85,
      notes: "from the other app",
      startedAt: { year: 2026, month: 12, day: 3 },
      customLists: ["Favorites"],
      updatedAt: 200,
    });
  });

  it("adds a manga in no list as Reading, as AniList does", () => {
    const next = applySave(doc(), "9", { progress: 1, score: 0 }, 200);
    expect(next.manga["9"]).toEqual({
      status: "CURRENT",
      progress: 1,
      updatedAt: 200,
    });
  });

  it("erases a date saved empty and a score of 0", () => {
    const before = applySave(
      doc(),
      "7",
      { progress: 3, score: 70, completedAt: { year: 2026, month: 1, day: 2 } },
      150,
    );
    const next = applySave(
      before,
      "7",
      {
        progress: 3,
        score: 0,
        completedAt: { year: null, month: null, day: null },
      },
      200,
    );
    expect(next.manga["7"]).not.toHaveProperty("completedAt");
    expect(next.manga["7"]).not.toHaveProperty("score");
  });

  it("reads a date the file wrote without its nulls as unchanged", () => {
    const before = {
      ...doc(),
      manga: { "7": { ...doc().manga["7"], startedAt: { year: 2026 } } },
    };
    const next = applySave(
      before,
      "7",
      {
        progress: 3,
        score: 70,
        startedAt: { year: 2026, month: null, day: null },
      },
      200,
    );
    expect(next).toBe(before);
  });

  it("hands back the same doc when nothing changed", () => {
    const before = doc();
    expect(applySave(before, "7", { progress: 3, score: 70 }, 200)).toBe(
      before,
    );
  });
});

describe("tracker entries", () => {
  it("saves a new one with its tracker id, and keeps it on later saves", () => {
    const key = "mangaupdates:55808135203";
    const added = applySave(doc(), key, { progress: 0, score: 0 }, 150);
    expect(added.manga[key]).toEqual({
      status: MediaListStatus.Current,
      progress: 0,
      trackers: { mangaupdates: "55808135203" },
      updatedAt: 150,
    });
    const read = applySave(added, key, { progress: 2, score: 0 }, 160);
    expect(read.manga[key]?.trackers).toEqual({ mangaupdates: "55808135203" });
    // An Undo of the first save leaves the record bare; the next brings it back.
    const bare = { ...read, manga: { [key]: { updatedAt: 165 } } };
    expect(
      applySave(bare, key, { progress: 1, score: 0 }, 166).manga[key]?.trackers,
    ).toEqual({ mangaupdates: "55808135203" });
    expect(applyRemove(read, key, 170).manga[key]).toEqual({
      progress: 2,
      trackers: { mangaupdates: "55808135203" },
      updatedAt: 170,
    });
  });

  it("adds a confirmed AniList id beside its own", () => {
    const key = "mangaupdates:55808135203";
    const linked = applySave(
      doc(),
      key,
      { progress: 0, score: 0, links: { anilist: "30002" } },
      150,
    );
    expect(linked.manga[key]?.trackers).toEqual({
      anilist: "30002",
      mangaupdates: "55808135203",
    });
    const later = applySave(linked, key, { progress: 1, score: 0 }, 160);
    expect(later.manga[key]?.trackers).toEqual(linked.manga[key]?.trackers);
    const unlinked = applySave(
      later,
      key,
      { progress: 1, score: 0, links: { anilist: null } },
      170,
    );
    expect(unlinked.manga[key]?.trackers).toEqual({
      mangaupdates: "55808135203",
    });
  });
});

describe("applyRemove", () => {
  it("clears status and lists and keeps progress, score and dates", () => {
    const listed = applySave(
      doc(),
      "7",
      { progress: 3, score: 70, customLists: ["Favorites"] },
      150,
    );
    expect(applyRemove(listed, "7", 200).manga["7"]).toEqual({
      progress: 3,
      score: 70,
      notes: "from the other app",
      updatedAt: 200,
    });
  });

  it("leaves a manga that has no entry alone", () => {
    const before = doc();
    expect(applyRemove(before, "9", 200)).toBe(before);
  });
});

describe("undoSave", () => {
  const before = { status: "PLANNING", progress: 4, score: 70, updatedAt: 1 };
  const after = {
    status: "CURRENT",
    progress: 5,
    startedAt: { year: 2026, month: null, day: null },
    updatedAt: 2,
  };

  it("puts back every field the save changed, a deleted score included", () => {
    expect(undoSave(after, before, after, 3)).toEqual({
      ...before,
      updatedAt: 3,
    });
  });

  it("keeps a sync's change to a field the save left alone", () => {
    const synced = { ...after, customLists: ["A"], other: 1, updatedAt: 5 };
    expect(undoSave(synced, before, after, 6)).toEqual({
      ...before,
      customLists: ["A"],
      other: 1,
      updatedAt: 6,
    });
  });

  it("undoes nothing when a sync changed a field the save wrote", () => {
    const synced = { ...after, progress: 6, updatedAt: 5 };
    expect(undoSave(synced, before, after, 6)).toBeUndefined();
  });

  it("matches a field a sync brought back in the file's form", () => {
    const pulled = { ...after, startedAt: { year: 2026 }, updatedAt: 5 };
    expect(undoSave(pulled, before, after, 6)).toEqual({
      ...before,
      updatedAt: 6,
    });
  });

  it("empties a record the save made, so a merge can't bring it back", () => {
    expect(undoSave(after, undefined, after, 3)).toEqual({ updatedAt: 3 });
  });

  it("leaves the record as it is when nothing is left to undo", () => {
    const now = { ...before, updatedAt: 5 };
    expect(undoSave(now, before, { ...before, updatedAt: 2 }, 6)).toBe(now);
  });

  it("undoes nothing when a sync removed the record", () => {
    expect(undoSave(undefined, before, after, 3)).toBeUndefined();
  });
});
