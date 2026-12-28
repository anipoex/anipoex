import { describe, expect, it, mock } from "bun:test";
import { ScoreFormat } from "@/graphql/types.generated";
import type { CatalogDoc, ProgressDoc } from "./files";
import { type AnilistSide, moveToAnilist } from "./move-anilist";

const row = { id: 7, title: { userPreferred: "Example" }, updatedAt: 1 };
const docsWith = (manga: ProgressDoc["manga"]) => ({
  catalog: { updatedAt: 0, manga: [row] as CatalogDoc["manga"], anime: [] },
  progress: { version: 1, updatedAt: 0, manga, anime: {} },
});
const reading = {
  status: "CURRENT",
  progress: 42,
  score: 85,
  startedAt: { year: 2024, month: 3, day: 1 },
  customLists: ["Favorites", "Webtoons"],
  updatedAt: 1,
};

function fakeAnilist({ names = ["Favorites"], fail = false } = {}) {
  return {
    names: mock(async () => names),
    setNames: mock(async (_: string[]) => {}),
    save: mock(async (_: unknown) => {
      if (fail) throw new Error("AniList said no");
    }),
  };
}

const side = (over: Partial<AnilistSide> = {}): AnilistSide => ({
  mediaId: 30002,
  format: ScoreFormat.Point_10Decimal,
  ...over,
});

describe("moveToAnilist", () => {
  it("saves every field of the entry, then tombstones the old key", async () => {
    const docs = docsWith({ "7": reading });
    const anilist = fakeAnilist({ names: ["Favorites", "Webtoons"] });
    const next = await moveToAnilist(
      { from: "local:7", side: side(), keep: "from", now: 5 },
      { docs: () => docs, anilist },
    );
    expect(anilist.save).toHaveBeenCalledWith({
      mediaId: 30002,
      status: "CURRENT",
      progress: 42,
      score: 8.5,
      startedAt: { year: 2024, month: 3, day: 1 },
      completedAt: { year: null, month: null, day: null },
      customLists: ["Favorites", "Webtoons"],
    });
    expect(anilist.setNames).not.toHaveBeenCalled();
    expect(next?.catalog.manga[0]).toMatchObject({ movedTo: "30002" });
    expect(next?.progress.manga["7"]).toBeUndefined();
  });

  it("updates the entry AniList already has when this one's data is kept", async () => {
    const anilist = fakeAnilist({ names: ["Favorites", "Webtoons"] });
    await moveToAnilist(
      { from: "local:7", side: side({ entryId: 99 }), keep: "from", now: 5 },
      { docs: () => docsWith({ "7": reading }), anilist },
    );
    expect(anilist.save.mock.calls[0]?.[0]).toMatchObject({ id: 99 });
  });

  it("creates the custom lists AniList lacks before saving", async () => {
    const anilist = fakeAnilist({ names: ["Favorites", "Old"] });
    await moveToAnilist(
      { from: "local:7", side: side(), keep: "from", now: 5 },
      { docs: () => docsWith({ "7": reading }), anilist },
    );
    expect(anilist.setNames).toHaveBeenCalledWith([
      "Favorites",
      "Old",
      "Webtoons",
    ]);
    expect(anilist.save).toHaveBeenCalled();
  });

  it("reads AniList's list shape and the account's spelling", async () => {
    const anilist = fakeAnilist({ names: ["favorites"] });
    await moveToAnilist(
      { from: "local:7", side: side(), keep: "from", now: 5 },
      {
        docs: () =>
          docsWith({
            "7": { ...reading, customLists: { Favorites: true, Old: false } },
          }),
        anilist,
      },
    );
    expect(anilist.setNames).not.toHaveBeenCalled();
    expect(anilist.save.mock.calls[0]?.[0]).toMatchObject({
      customLists: ["favorites"],
    });
  });

  it("writes nothing to AniList when AniList's data is kept", async () => {
    const anilist = fakeAnilist();
    const next = await moveToAnilist(
      { from: "local:7", side: side({ entryId: 99 }), keep: "to", now: 5 },
      { docs: () => docsWith({ "7": reading }), anilist },
    );
    expect(anilist.save).not.toHaveBeenCalled();
    expect(anilist.names).not.toHaveBeenCalled();
    expect(next?.catalog.manga[0]).toMatchObject({ movedTo: "30002" });
  });

  it("changes nothing when the save fails", async () => {
    const anilist = fakeAnilist({ fail: true });
    const move = moveToAnilist(
      { from: "local:7", side: side(), keep: "from", now: 5 },
      { docs: () => docsWith({ "7": reading }), anilist },
    );
    await expect(move).rejects.toThrow("AniList said no");
  });

  it("moves a MangaUpdates entry into a progress tombstone", async () => {
    const anilist = fakeAnilist();
    const next = await moveToAnilist(
      { from: "mangaupdates:9", side: side(), keep: "from", now: 5 },
      {
        docs: () =>
          docsWith({ "mangaupdates:9": { ...reading, customLists: [] } }),
        anilist,
      },
    );
    expect(anilist.save.mock.calls[0]?.[0]).toMatchObject({ customLists: [] });
    expect(next?.progress.manga["mangaupdates:9"]).toEqual({
      updatedAt: 5,
      deletedAt: 5,
      movedTo: "30002",
    });
  });
});
