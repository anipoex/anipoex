import { describe, expect, it } from "bun:test";
import { fromHundred } from "@/features/manga/utils/score-scale";
import {
  toSaveVariables,
  toTrackingForm,
} from "@/features/manga/utils/tracking-form";
import { MediaListStatus, ScoreFormat } from "@/graphql/types.generated";
import { type ProgressDoc, parseProgress } from "./files";
import { applyRemove, applySave } from "./save";
import { toLocalManga } from "./to-manga";

const entry = { id: 7, title: { userPreferred: "Example 7" } };
const doc = (): ProgressDoc => ({
  ...parseProgress(""),
  manga: {
    "7": {
      status: "CURRENT",
      progress: 12,
      score: 85,
      startedAt: { year: 2026, month: 12, day: 3 },
      customLists: ["Favorites"],
      updatedAt: 100,
    },
  },
});

/** What the sheet seeds from, in the viewer's score format. */
const seed = (progress: ProgressDoc, format: ScoreFormat) => {
  const { tracking } = toLocalManga(entry, progress.manga["7"]);
  return toTrackingForm({
    ...tracking,
    score: fromHundred(tracking.score ?? 0, format),
  });
};

describe("a local manga through the tracking sheet", () => {
  it("seeds the sheet with the entry, the score in the viewer's format", () => {
    const form = seed(doc(), ScoreFormat.Point_10Decimal);
    expect(form).toMatchObject({
      status: "CURRENT",
      progress: 12,
      score: 8.5,
      customLists: ["Favorites"],
    });
    expect(form.startedAt?.getDate()).toBe(3);
  });

  it("shows a stored score on the viewer's step, with no float noise", () => {
    expect(fromHundred(87, ScoreFormat.Point_10Decimal)).toBe(8.7);
    expect(fromHundred(73, ScoreFormat.Point_10Decimal)).toBe(7.3);
    expect(fromHundred(87, ScoreFormat.Point_5)).toBe(4);
    expect(fromHundred(33, ScoreFormat.Point_3)).toBe(1);
  });

  it("keeps progress, score and dates after Remove for adding back", () => {
    const removed = applyRemove(doc(), 7, 200);
    const { tracking } = toLocalManga(entry, removed.manga["7"]);
    expect(tracking.status).toBeNull();
    const form = seed(removed, ScoreFormat.Point_100);
    expect(form).toMatchObject({ status: undefined, progress: 12, score: 85 });
    expect(form.customLists).toEqual([]);
    expect(form.startedAt?.getFullYear()).toBe(2026);
  });

  it("undoes an add back to the removed entry: save back, then Remove", () => {
    const removed = applyRemove(doc(), 7, 200);
    const before = seed(removed, ScoreFormat.Point_100);
    const after = { ...before, status: MediaListStatus.Current, progress: 13 };
    const added = applySave(
      removed,
      7,
      toSaveVariables(before, after, { mediaId: 7 }),
      300,
    );
    const back = applyRemove(
      applySave(added, 7, toSaveVariables(after, before, { mediaId: 7 }), 400),
      7,
      400,
    );
    expect(back.manga["7"]).toMatchObject({ progress: 12, score: 85 });
    expect(back.manga["7"]).not.toHaveProperty("status");
    expect(back.manga["7"]).not.toHaveProperty("customLists");
  });
});
