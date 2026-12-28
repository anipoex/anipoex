import { describe, expect, it, mock } from "bun:test";
import { mockExtensions } from "@/features/extensions/utils/extensions.mock";
import { mockClient } from "@/graphql/client.mock";
import {
  MediaFormat,
  MediaRelation,
  MediaStatus,
  MediaType,
} from "@/graphql/types.generated";
import { memoryStorage } from "../utils/chapter-storage/chapter-storage.mock";
import { mangaKey } from "../utils/manga-key";

mock.module("@/features/extensions", () =>
  mockExtensions({
    runtime: {
      search: async () => ({ mangas: [], hasNextPage: false }),
      chapters: async () => ({ chapters: [] }),
      challengedHosts: async () => [],
    },
  }),
);
mock.module("@/components/ui/toast", () => ({
  toast: Object.assign(() => {}, { error() {} }),
}));
mock.module("../utils/scan-activity", () => ({
  startScanActivity: () => ({ progress() {}, mark() {}, end() {} }),
  startLibraryActivity: () => ({
    manga: () => () => ({ progress() {}, mark() {}, end() {} }),
    finishing() {},
    end() {},
  }),
}));
mock.module("../utils/chapter-storage", () => memoryStorage);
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

// Finished manga of 81 whose pages run on to 103.
const FIRST = 990_001;
const SECOND = 990_002;
const SEQUEL = 990_003;
const CACHED = 990_004;
const CHAINED = 990_005;
const FINISHED_SEQUEL = 990_006;
const THIRD = 990_007;
const STALE = 990_008;
const NEXT = 990_009;
const sequelOf = (
  id: number,
  status: MediaStatus,
  chapters: number | null,
) => ({
  relations: {
    edges: [
      {
        relationType: MediaRelation.Sequel,
        node: {
          id,
          type: MediaType.Manga,
          format: MediaFormat.Manga,
          status,
          chapters,
          title: { userPreferred: `Sequel ${id}` },
        },
      },
    ],
  },
});
const releasing = sequelOf(SEQUEL, MediaStatus.Releasing, null);
// What AniList answers, and what the cache holds after: by id.
const answers = new Map<number, unknown>([
  [FIRST, releasing],
  [SECOND, releasing],
  [CHAINED, sequelOf(FINISHED_SEQUEL, MediaStatus.Finished, 10)],
  [FINISHED_SEQUEL, sequelOf(THIRD, MediaStatus.Releasing, null)],
]);
const cached = new Map<number, unknown>([[CACHED, releasing]]);
let failing = false;
const query = mock(async ({ variables }: { variables: { id: number } }) => {
  if (failing) throw new Error("offline");
  const media = answers.get(variables.id);
  cached.set(variables.id, media);
  return { data: { Media: media } };
});
mock.module("@/graphql/client", () =>
  mockClient({
    cache: {
      identify: ({ id }: { id: number }) => id,
      readFragment: ({
        fragmentName,
        id,
      }: {
        fragmentName: string;
        id: number;
      }) =>
        fragmentName === "MangaMedia"
          ? { status: MediaStatus.Finished, chapters: 81 }
          : (cached.get(id) ?? null),
    },
    client: { query },
  }),
);

const { probes$ } = await import("./probes");
const { exclusions$ } = await import("./exclusions");
const { findSequelNotices, markNoticed, showLast, sourceLast } = await import(
  "./next-seasons"
);

for (const id of [FIRST, SECOND, CACHED, CHAINED])
  probes$[String(id)].set({
    a: {
      provider: "a",
      latest: 81,
      count: 81,
      matched: true,
      checkedAt: 0,
      beyond: 103,
    } as never,
  });
const k = (id: number) => mangaKey("anilist", id);
const manga = [
  { key: k(FIRST), name: "First" },
  { key: k(SECOND), name: "Second" },
];

describe("findSequelNotices", () => {
  it("asks no detail off screen", async () => {
    const { notices, ends } = await findSequelNotices(manga);
    expect(notices).toEqual([]);
    expect(ends.size).toBe(0);
    expect(query).not.toHaveBeenCalled();
  });

  it("keeps the try when the detail doesn't answer", async () => {
    failing = true;
    await findSequelNotices(manga, { ask: true });
    failing = false;
    expect(query).toHaveBeenCalledTimes(1);
    const { notices } = await findSequelNotices(manga, { ask: true });
    expect(notices.map((n) => n.mangaId)).toEqual([FIRST]);
    expect(query).toHaveBeenCalledTimes(2);
    query.mockClear();
  });

  it("asks one detail per call, each manga once per device", async () => {
    const { notices, ends } = await findSequelNotices(manga, { ask: true });
    // The first is cached now: only the second is asked.
    expect(query).toHaveBeenCalledTimes(1);
    expect(notices.map((n) => [n.mangaId, n.sequelId])).toEqual([
      [FIRST, SEQUEL],
      [SECOND, SEQUEL],
    ]);
    expect(notices[0].body).toBe("New season of First · 22 chapters");
    expect([...ends]).toEqual([
      [k(FIRST), 81],
      [k(SECOND), 81],
    ]);
    await findSequelNotices(manga, { ask: true });
    expect(query).toHaveBeenCalledTimes(1);
    query.mockClear();
  });

  it("trims a manga whose sequel was already announced", async () => {
    markNoticed(SEQUEL);
    const { notices, ends } = await findSequelNotices([
      { key: k(CACHED), name: "Cached" },
    ]);
    expect(notices).toEqual([]);
    expect(ends.get(k(CACHED))).toBe(81);
  });

  it("follows a finished sequel to the next one", async () => {
    const { notices } = await findSequelNotices(
      [{ key: k(CHAINED), name: "Chained" }],
      { ask: true },
    );
    // The detail, then the finished sequel's relations.
    expect(query).toHaveBeenCalledTimes(2);
    expect(notices.map((n) => [n.sequelId, n.body])).toEqual([
      [FINISHED_SEQUEL, "New season of Chained · 10 chapters"],
    ]);
  });

  it("counts a loaded list past an older probe, never lower", () => {
    probes$[String(STALE)].set({
      a: {
        provider: "a",
        latest: 81,
        count: 81,
        matched: true,
        checkedAt: 0,
      } as never,
    });
    expect(sourceLast(k(STALE))).toBe(81);
    showLast(k(STALE), "a", 102);
    showLast(k(STALE), "a", 90);
    expect(sourceLast(k(STALE))).toBe(102);
  });

  it("leaves an excluded source's list out", () => {
    showLast(k(STALE), "b", 110);
    exclusions$[String(STALE)].b.set({ updatedAt: 1 } as never);
    expect(sourceLast(k(STALE))).toBe(102);
  });

  it("posts no notice for a list seen on screen", async () => {
    cached.set(STALE, sequelOf(NEXT, MediaStatus.Releasing, null));
    const { notices, ends } = await findSequelNotices([
      { key: k(STALE), name: "Stale" },
    ]);
    expect(notices).toEqual([]);
    expect(ends.has(k(STALE))).toBe(false);
  });
});
