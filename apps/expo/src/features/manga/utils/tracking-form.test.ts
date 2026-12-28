import { describe, expect, it } from "bun:test";
import { MediaListStatus } from "@/graphql/types.generated";
import { formatDate } from "@/utils/utils";
import {
  describeChanges,
  setProgress,
  setStatus,
  type TrackingForm,
  toPendingEdits,
  toSaveVariables,
  toTrackingForm,
} from "./tracking-form";

const TODAY = new Date(2025, 5, 10);

const form = (over: Partial<TrackingForm> = {}): TrackingForm => ({
  status: MediaListStatus.Current,
  progress: 10,
  score: 0,
  startedAt: undefined,
  completedAt: undefined,
  repeat: 0,
  customLists: [],
  ...over,
});

describe("toTrackingForm", () => {
  it("leaves an untracked manga without a status", () => {
    // Defaulting to Planning made the sheet claim a list the manga is not on.
    expect(toTrackingForm(null)).toEqual(
      form({
        status: undefined,
        progress: 0,
        score: 0,
      }),
    );
  });

  it("reads the entry, converting the fuzzy dates", () => {
    const result = toTrackingForm({
      status: MediaListStatus.Completed,
      progress: 245,
      score: 8.5,
      startedAt: { year: 2025, month: 3, day: 4 },
      completedAt: null,
    });

    expect(result.status).toBe(MediaListStatus.Completed);
    expect(result.progress).toBe(245);
    expect(result.score).toBe(8.5);
    expect(result.startedAt?.getFullYear()).toBe(2025);
    expect(result.completedAt).toBeUndefined();
  });

  it("drops lists no longer on the account", () => {
    const customLists = { "List A": true, Gone: true, "List B": false };
    expect(toTrackingForm({ customLists }, ["List A"]).customLists).toEqual([
      "List A",
    ]);
    expect(toTrackingForm({ customLists }).customLists).toEqual([
      "List A",
      "Gone",
    ]);
  });
});

describe("setStatus", () => {
  it("fills progress and the finish date when completing", () => {
    const result = setStatus(form(), MediaListStatus.Completed, 245, TODAY);

    expect(result.progress).toBe(245);
    expect(result.completedAt).toEqual(TODAY);
  });

  it("keeps a finish date the user already picked", () => {
    const picked = new Date(2024, 0, 2);
    const result = setStatus(
      form({ completedAt: picked }),
      MediaListStatus.Completed,
      245,
      TODAY,
    );

    expect(result.completedAt).toEqual(picked);
  });

  it("dates a late Completed by the last chapter read", () => {
    const finished = new Date(2025, 4, 4);
    const result = setStatus(form(), MediaListStatus.Completed, 121, TODAY, {
      completedAt: finished,
    });

    expect(result.completedAt).toEqual(finished);
    // Today would start the reading after it ended.
    expect(result.startedAt).toBeUndefined();
  });

  it("takes the start from the first chapter read when known", () => {
    const started = new Date(2024, 1, 1);
    const result = setStatus(form(), MediaListStatus.Completed, 121, TODAY, {
      startedAt: started,
      completedAt: new Date(2025, 4, 4),
    });

    expect(result.startedAt).toEqual(started);
  });

  it("keeps dates the user already has over the activity's", () => {
    const picked = new Date(2024, 0, 2);
    const result = setStatus(
      form({ startedAt: picked, completedAt: picked }),
      MediaListStatus.Completed,
      121,
      TODAY,
      { startedAt: new Date(2023, 0, 1), completedAt: new Date(2025, 4, 4) },
    );

    expect(result.startedAt).toEqual(picked);
    expect(result.completedAt).toEqual(picked);
  });

  it("drops the finish date when the entry leaves Completed", () => {
    const result = setStatus(
      form({ status: MediaListStatus.Completed, completedAt: TODAY }),
      MediaListStatus.Current,
      245,
      TODAY,
    );

    expect(result.completedAt).toBeUndefined();
  });

  it("keeps the finish date between two unfinished statuses", () => {
    const picked = new Date(2024, 0, 2);
    const result = setStatus(
      form({ status: MediaListStatus.Paused, completedAt: picked }),
      MediaListStatus.Dropped,
      245,
      TODAY,
    );

    expect(result.completedAt).toEqual(picked);
  });

  it("leaves progress alone when the chapter count is unknown", () => {
    const result = setStatus(form(), MediaListStatus.Completed, null, TODAY);

    expect(result.progress).toBe(10);
  });

  it("stamps the start date when reading begins", () => {
    const result = setStatus(
      form({ status: MediaListStatus.Planning, progress: 0 }),
      MediaListStatus.Current,
      245,
      TODAY,
    );

    expect(result.startedAt).toEqual(TODAY);
  });
});

describe("setProgress", () => {
  it("dates the Completed that the last chapter brings by the last read", () => {
    const finished = new Date(2025, 4, 4);
    const result = setProgress(form({ progress: 120 }), 121, 121, TODAY, {
      completedAt: finished,
    });

    expect(result.status).toBe(MediaListStatus.Completed);
    expect(result.completedAt).toEqual(finished);
  });

  it("clamps to the chapter count", () => {
    expect(setProgress(form(), 900, 245, TODAY).progress).toBe(245);
  });

  it("clamps to zero", () => {
    expect(setProgress(form(), -3, 245, TODAY).progress).toBe(0);
  });

  it("accepts any count when the total is unknown", () => {
    expect(setProgress(form(), 900, null, TODAY).progress).toBe(900);
  });

  it("stamps the start date on the first chapter", () => {
    const result = setProgress(form({ progress: 0 }), 1, 245, TODAY);

    expect(result.startedAt).toEqual(TODAY);
  });

  it("invents no start date once reading is already under way", () => {
    const result = setProgress(form({ progress: 40 }), 41, 245, TODAY);

    expect(result.startedAt).toBeUndefined();
  });

  it("invents no start date when the last chapter completes the entry", () => {
    const result = setProgress(form({ progress: 244 }), 245, 245, TODAY);

    expect(result.startedAt).toBeUndefined();
    expect(result.completedAt).toEqual(TODAY);
  });

  it("completes the entry when progress reaches the total", () => {
    const result = setProgress(form(), 245, 245, TODAY);

    expect(result.status).toBe(MediaListStatus.Completed);
    expect(result.completedAt).toEqual(TODAY);
  });

  it("does not complete an entry the user dropped", () => {
    const result = setProgress(
      form({ status: MediaListStatus.Dropped }),
      245,
      245,
      TODAY,
    );

    expect(result.status).toBe(MediaListStatus.Dropped);
  });
});

describe("toSaveVariables", () => {
  it("sends the entry id when updating", () => {
    const before = form();
    expect(
      toSaveVariables(before, form({ score: 8.5 }), {
        mediaId: 30002,
        entryId: 77,
      }),
    ).toEqual({
      id: 77,
      mediaId: 30002,
      status: MediaListStatus.Current,
      progress: 10,
      score: 8.5,
    });
  });

  it("omits customLists when unchanged", () => {
    const before = form({ customLists: ["List A", "List B"] });
    const after = form({ customLists: ["List B", "List A"], progress: 11 });
    const variables = toSaveVariables(before, after, { mediaId: 30002 });

    expect(variables).not.toHaveProperty("customLists");
  });

  it("sends the whole set when it changed", () => {
    const send = (from: string[], to: string[]) =>
      toSaveVariables(form({ customLists: from }), form({ customLists: to }), {
        mediaId: 30002,
      }).customLists;

    expect(send(["List A"], ["List A", "List B"])).toEqual([
      "List A",
      "List B",
    ]);
    expect(send(["List A"], [])).toEqual([]);
  });

  it("omits the id when creating", () => {
    const variables = toSaveVariables(form(), form(), { mediaId: 30002 });

    expect(variables.id).toBeUndefined();
    expect(variables.mediaId).toBe(30002);
  });

  it("sends no status for an entry that never had one", () => {
    // `$status` is nullable in the mutation, so leaving it out asks AniList to
    // keep whatever it has rather than asserting a list the user never picked.
    const empty = toTrackingForm(null);
    const variables = toSaveVariables(empty, empty, { mediaId: 30002 });

    expect(variables.status).toBeUndefined();
  });

  it("leaves an untouched partial date alone", () => {
    // Read as unset, it would go out as the null triple that erases it.
    const before = toTrackingForm({
      startedAt: { year: 2019, month: null, day: null },
      completedAt: { year: 2020, month: 4, day: null },
    });
    const variables = toSaveVariables(
      before,
      { ...before, score: 7 },
      { mediaId: 30002 },
    );

    expect(variables).not.toHaveProperty("startedAt");
    expect(variables).not.toHaveProperty("completedAt");
  });

  it("sends a date the user changed", () => {
    const variables = toSaveVariables(form(), form({ startedAt: TODAY }), {
      mediaId: 30002,
    });

    expect(variables.startedAt).toEqual({ year: 2025, month: 6, day: 10 });
    expect(variables).not.toHaveProperty("completedAt");
  });

  it("erases a date the user cleared", () => {
    const variables = toSaveVariables(form({ completedAt: TODAY }), form(), {
      mediaId: 30002,
    });

    expect(variables.completedAt).toEqual({
      year: null,
      month: null,
      day: null,
    });
  });
});

describe("toPendingEdits", () => {
  it("keeps the whole set of lists, only when it changed", () => {
    const before = form({ customLists: ["A", "B"] });
    expect(toPendingEdits(before, form({ customLists: ["B", "A"] }))).toEqual(
      {},
    );
    expect(toPendingEdits(before, form({ customLists: ["A"] }))).toEqual({
      customLists: ["A"],
    });
  });

  it("keeps only the fields that changed", () => {
    expect(
      toPendingEdits(
        form(),
        form({ status: MediaListStatus.Paused, score: 8 }),
      ),
    ).toEqual({ status: MediaListStatus.Paused, score: 8 });
  });

  it("keeps a changed date as AniList takes it, a cleared one as nulls", () => {
    expect(
      toPendingEdits(
        form({ completedAt: TODAY }),
        form({ startedAt: new Date(2025, 5, 10) }),
      ),
    ).toEqual({
      startedAt: { year: 2025, month: 6, day: 10 },
      completedAt: { year: null, month: null, day: null },
    });
  });

  it("is empty when nothing changed", () => {
    expect(
      toPendingEdits(
        form({ startedAt: TODAY }),
        form({ startedAt: new Date(TODAY) }),
      ),
    ).toEqual({});
  });
});

describe("describeChanges", () => {
  const TODAY_LABEL = formatDate(TODAY);

  it("lists everything completing an entry fills in", () => {
    const before = form({ status: MediaListStatus.Planning, progress: 0 });
    const after = setStatus(before, MediaListStatus.Completed, 245, TODAY);

    expect(describeChanges(before, after, "status", 245)).toEqual([
      "Progress \u2192 245/245",
      `Start date \u2192 ${TODAY_LABEL}`,
      `Finish date \u2192 ${TODAY_LABEL}`,
    ]);
  });

  it("announces the finish date it takes back", () => {
    const before = form({
      status: MediaListStatus.Completed,
      startedAt: TODAY,
      completedAt: TODAY,
    });
    const after = setStatus(before, MediaListStatus.Current, 245, TODAY);

    expect(describeChanges(before, after, "status", 245)).toEqual([
      "Finish date cleared",
    ]);
  });

  it("announces the status the last chapter rolls into", () => {
    const before = form({ status: MediaListStatus.Current, progress: 244 });
    const after = setProgress(before, 245, 245, TODAY);

    expect(describeChanges(before, after, "progress", 245)).toEqual([
      "Status \u2192 Completed",
      `Finish date \u2192 ${TODAY_LABEL}`,
    ]);
  });

  it("lists every changed field when none is being edited", () => {
    const before = form({ progress: 12 });
    const after = setProgress(before, 13, 48, TODAY);

    expect(describeChanges(before, after, undefined, 48)).toEqual([
      "Progress \u2192 13/48",
    ]);
  });

  it("never repeats the field being edited", () => {
    const before = form({ status: MediaListStatus.Planning, progress: 0 });
    const after = setStatus(before, MediaListStatus.Current, 245, TODAY);

    expect(describeChanges(before, after, "status", 245)).toEqual([
      `Start date \u2192 ${TODAY_LABEL}`,
    ]);
  });

  it("says nothing when the rules do nothing", () => {
    const before = form({
      status: MediaListStatus.Paused,
      startedAt: TODAY,
    });
    const after = setStatus(before, MediaListStatus.Dropped, 245, TODAY);

    expect(describeChanges(before, after, "status", 245)).toEqual([]);
  });

  it("drops the total from progress when the source has no count", () => {
    const before = form({ status: MediaListStatus.Current, progress: 10 });
    const after = { ...before, progress: 12 };

    expect(describeChanges(before, after, "status", null)).toEqual([
      "Progress \u2192 12",
    ]);
  });
});
