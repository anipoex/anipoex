import { describe, expect, it } from "bun:test";
import { MediaListStatus } from "@/graphql/types.generated";
import { parseProgress } from "./files";
import { applyRemove, applySave } from "./save";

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
  it("saves the fields and keeps the ones it doesn't set", () => {
    const next = applySave(
      doc(),
      7,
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
    const next = applySave(doc(), 9, { progress: 1, score: 0 }, 200);
    expect(next.manga["9"]).toEqual({
      status: "CURRENT",
      progress: 1,
      updatedAt: 200,
    });
  });

  it("erases a date saved empty and a score of 0", () => {
    const before = applySave(
      doc(),
      7,
      { progress: 3, score: 70, completedAt: { year: 2026, month: 1, day: 2 } },
      150,
    );
    const next = applySave(
      before,
      7,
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
      7,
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
    expect(applySave(before, 7, { progress: 3, score: 70 }, 200)).toBe(before);
  });
});

describe("applyRemove", () => {
  it("clears status and lists and keeps progress, score and dates", () => {
    const listed = applySave(
      doc(),
      7,
      { progress: 3, score: 70, customLists: ["Favorites"] },
      150,
    );
    expect(applyRemove(listed, 7, 200).manga["7"]).toEqual({
      progress: 3,
      score: 70,
      notes: "from the other app",
      updatedAt: 200,
    });
  });

  it("leaves a manga that has no entry alone", () => {
    const before = doc();
    expect(applyRemove(before, 9, 200)).toBe(before);
  });
});
