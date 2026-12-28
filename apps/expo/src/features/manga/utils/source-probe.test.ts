import { expect, it } from "bun:test";
import { MAX_GAPS } from "./msu";
import { capProbe, chapterGaps, toProbe } from "./source-probe";

const MD = { id: "1234567890123456789", name: "Example" };
const row = (number: number) => ({
  id: `/c/${number}`,
  number,
  title: "",
  date: "",
  scanlator: null,
  memo: null,
});

it("latest is the highest numbered chapter", () =>
  expect(
    toProbe(MD, { chapters: [row(1), row(12.5), row(10)], offset: 81 }, 5),
  ).toEqual({
    provider: MD.id,
    providerName: "Example",
    latest: 12.5,
    count: 3,
    matched: true,
    errored: false,
    gaps: [11, 9, 8, 7, 6, 5, 4, 3, 2],
    offset: 81,
    updatedAt: 5,
  }));
it("a list with no missing whole number has no gaps", () =>
  expect(
    toProbe(MD, { chapters: [row(1), row(2), row(2.5), row(3)], offset: 0 }, 5),
  ).not.toHaveProperty("gaps"));
it("keeps the newest gaps only", () =>
  expect(chapterGaps([1, 500], 500)).toEqual(
    Array.from({ length: MAX_GAPS }, (_, i) => 499 - i),
  ));
it("unnumbered chapters don't count", () =>
  expect(
    toProbe(MD, { chapters: [row(-1), row(-1)], offset: 0 }, 5),
  ).toMatchObject({
    latest: 0,
    count: 2,
    matched: true,
  }));
it("an empty chapter list is no match", () =>
  expect(toProbe(MD, { chapters: [], offset: 0 }, 5)).toMatchObject({
    matched: false,
    count: 0,
    errored: false,
  }));
it("no equal title is no match", () =>
  expect(toProbe(MD, "no-match", 5)).toMatchObject({
    matched: false,
    count: 0,
    latest: 0,
    errored: false,
  }));
it("a failed read is an error and keeps its message", () =>
  expect(toProbe(MD, { error: new Error("HTTP 403") }, 5)).toMatchObject({
    matched: false,
    count: 0,
    latest: 0,
    errored: true,
    error: "HTTP 403",
  }));
it("a read that threw a non-Error keeps it as text", () =>
  expect(toProbe(MD, { error: "boom" }, 5).error).toBe("boom"));

it("stops a probe at a finished manga's end, keeping the gaps below it", () => {
  const probe = toProbe(
    MD,
    { chapters: [90, 82, 81, 79].map(row), offset: 0 },
    0,
  );
  const capped = capProbe(probe, 81);
  const whole = [83, ...Array.from({ length: 81 }, (_, i) => 81 - i)];
  expect(capped.latest).toBe(81);
  expect(capped.gaps?.slice(0, 2)).toEqual([80, 78]);
  expect(
    // 1–81 and 83: the gap at 82 is the sequel's.
    capProbe(toProbe(MD, { chapters: whole.map(row), offset: 0 }, 0), 81).gaps,
  ).toBeUndefined();
});
