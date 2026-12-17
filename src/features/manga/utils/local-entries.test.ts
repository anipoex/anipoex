import { describe, expect, it } from "bun:test";
import { toLocalManga } from "@/features/local-catalog/utils/to-manga";
import { MediaListStatus, ScoreFormat } from "@/graphql/types.generated";
import {
  addLocalCounts,
  addLocalToLists,
  withLocalEntries,
} from "./local-entries";
import { mangaKey } from "./manga-key";
import { customKey } from "./parse-list";
import type { MangaEntry } from "./to-entries";

const reading = toLocalManga(
  { id: 7, title: { userPreferred: "Example local" }, genres: ["Drama"] },
  {
    updatedAt: 0,
    status: "CURRENT",
    progress: 3,
    score: 85,
    customLists: { Favorites: true },
  },
);
const planned = toLocalManga(
  { id: 8, title: { userPreferred: "Example planned" } },
  { updatedAt: 0, status: "PLANNING" },
);
const unlisted = toLocalManga({ id: 9, title: { userPreferred: "Example" } });
const local = [reading, planned, unlisted];
// An AniList manga with the same number as the local one.
const anilist = { id: 7, title: { userPreferred: "Example" } } as MangaEntry;
const anilistFields = { [mangaKey("anilist", 7)]: { progress: 1 } };

describe("withLocalEntries", () => {
  it("adds a Reading local manga to Reading and its custom list only", () => {
    const current = withLocalEntries(
      [anilist],
      anilistFields,
      local,
      MediaListStatus.Current,
      ScoreFormat.Point_10,
    );
    expect(current.entries).toEqual([anilist, reading.media]);
    expect(current.fields[mangaKey("anilist", 7)]).toEqual({ progress: 1 });
    expect(current.fields[reading.key]).toMatchObject({
      progress: 3,
      score: 9,
    });

    const favorites = withLocalEntries(
      [],
      {},
      local,
      customKey("favorites"),
      ScoreFormat.Point_10,
    );
    expect(favorites.entries).toEqual([reading.media]);
    expect(
      withLocalEntries([], {}, local, MediaListStatus.Dropped, null).entries,
    ).toEqual([]);
  });

  it("keeps AniList's arrays when the list holds no local manga", () => {
    const entries = [anilist];
    const out = withLocalEntries(
      entries,
      anilistFields,
      local,
      MediaListStatus.Completed,
      null,
    );
    expect(out.entries).toBe(entries);
    expect(out.fields).toBe(anilistFields);
  });
});

describe("local counts", () => {
  it("adds local manga to their status, once AniList's counts load", () => {
    const counts = addLocalCounts(
      {
        CURRENT: 2,
        PLANNING: null,
        COMPLETED: 0,
        DROPPED: 0,
        PAUSED: 0,
        REPEATING: 0,
      },
      local,
    );
    expect(counts.CURRENT).toBe(3);
    expect(counts.PLANNING).toBeNull();
    expect(counts.COMPLETED).toBe(0);
  });

  it("adds local manga to the account's custom lists by name", () => {
    expect(
      addLocalToLists(
        [
          { name: "Favorites", key: customKey("Favorites"), count: 1 },
          { name: "Other", key: customKey("Other"), count: 0 },
        ],
        local,
      )?.map((list) => list.count),
    ).toEqual([2, 0]);
    expect(addLocalToLists(null, local)).toBeNull();
  });
});
