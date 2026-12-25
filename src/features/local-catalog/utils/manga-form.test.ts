import { describe, expect, it } from "bun:test";
import type { CatalogEntry } from "./files";
import {
  type DateFields,
  dateProblem,
  emptyForm,
  entryFrom,
  formErrors,
  formFrom,
} from "./manga-form";

describe("manga form", () => {
  it("makes an entry from one title alone, copying it to no other field", () => {
    const entry = entryFrom(emptyForm("Example Title"), { id: 7, now: 5 });
    expect(entry).toEqual({
      id: 7,
      type: "MANGA",
      title: { userPreferred: "Example Title", english: "Example Title" },
      updatedAt: 5,
    });
    expect(formErrors(emptyForm("Example Title"))).toEqual({});
  });

  it("shows the preferred title, and reads the choice back", () => {
    const form = { ...emptyForm("E"), romaji: "R" };
    const saved = (preferred: "english" | "romaji" | "native") =>
      entryFrom({ ...form, preferred }, { id: 1 });
    expect(saved("english").title.userPreferred).toBe("E");
    expect(saved("romaji").title.userPreferred).toBe("R");
    expect(formFrom(saved("romaji")).preferred).toBe("romaji");
    // Blank, it falls back to the first title there is.
    expect(saved("native").title.userPreferred).toBe("E");
  });

  it("changes only the shown title when only the choice changes", () => {
    const title = { userPreferred: "E", english: "E", native: "N" };
    const existing = { id: 1, title };
    const form = { ...formFrom(existing), preferred: "native" as const };
    const entry = entryFrom(form, { id: 1, existing });
    expect(entry.title).toEqual({ ...title, userPreferred: "N" });
    expect(entry.synonyms).toBeUndefined();
    const untitled = { id: 2, title: { userPreferred: "Old" } };
    const kept = entryFrom(
      { ...formFrom(untitled), preferred: "native" },
      { id: 2, existing: untitled },
    );
    expect(kept.title).toEqual(untitled.title);
    expect(kept.synonyms).toBeUndefined();
    const unplaced = { id: 3, title: { userPreferred: "Old", native: "N" } };
    const moved = entryFrom(
      { ...formFrom(unplaced), preferred: "native" },
      { id: 3, existing: unplaced },
    );
    expect(moved.title.userPreferred).toBe("N");
    expect(moved.synonyms).toEqual(["Old"]);
  });

  it("keeps the choice a sync brought while the titles were edited", () => {
    const title = { userPreferred: "E", english: "E", romaji: "R" };
    const base = { id: 1, title };
    const existing = { id: 1, title: { ...title, userPreferred: "R" } };
    const form = { ...formFrom(base), english: "E2" };
    expect(entryFrom(form, { id: 1, existing, base }).title).toEqual({
      userPreferred: "R",
      english: "E2",
      romaji: "R",
    });
  });

  it("shows an entry's titles as stored, and lets one with none stay so", () => {
    const existing = { id: 2, title: { userPreferred: "Old" } } as CatalogEntry;
    const form = { ...formFrom(existing), genres: "Drama" };
    expect([form.english, form.romaji, form.native]).toEqual(["", "", ""]);
    expect(formErrors(form, existing)).toEqual({});
    expect(entryFrom(form, { id: 2, existing }).title).toEqual(existing.title);
    const placed = { ...form, romaji: "Old" };
    expect(entryFrom(placed, { id: 2, existing }).synonyms).toBeUndefined();
    const titled = { id: 3, title: { userPreferred: "E", english: "E" } };
    const cleared = { ...formFrom(titled), english: "" };
    expect(Object.keys(formErrors(cleared, titled))).toEqual(["english"]);
  });

  it("round-trips every field, and keeps the entry's fields it doesn't show", () => {
    const existing = {
      id: 7,
      title: { userPreferred: "Old", english: "Old" },
      idMal: 12,
      coverImage: { extraLarge: "https://example.com/old.jpg", color: "#fff" },
      updatedAt: 1,
    } as CatalogEntry;
    const form = {
      ...emptyForm("Example English"),
      romaji: "Example Romaji",
      native: "Example Native",
      preferred: "native" as const,
      synonyms: "Example A, the B\nExample C",
      cover: "https://example.com/cover.jpg",
      banner: "https://example.com/banner.jpg",
      description: "About it.",
      genres: "Action, Drama",
      kind: "manhwa" as const,
      status: "RELEASING",
      chapters: "120",
      volumes: "",
      start: { year: "2020", month: "3", day: "" },
      end: { year: "", month: "", day: "" },
      adult: true,
      siteUrl: "https://example.com/series",
    };
    const entry = entryFrom(form, { id: 7, existing, now: 9 });
    expect(entry).toMatchObject({
      id: 7,
      idMal: 12,
      format: "MANGA",
      countryOfOrigin: "KR",
      status: "RELEASING",
      chapters: 120,
      startDate: { year: 2020, month: 3 },
      isAdult: true,
      synonyms: ["Example A, the B", "Example C"],
      genres: ["Action", "Drama"],
      coverImage: {
        extraLarge: "https://example.com/cover.jpg",
        large: "https://example.com/cover.jpg",
      },
      updatedAt: 9,
    });
    expect(entry.coverImage).not.toHaveProperty("color");
    expect(entry.volumes).toBeUndefined();
    expect(entry.endDate).toBeUndefined();
    expect(formFrom(entry)).toEqual(form);
  });

  it("reads a kind from the format and country", () => {
    const kind = (format: string, country?: string) =>
      formFrom({
        id: 1,
        title: { userPreferred: "Example" },
        format,
        countryOfOrigin: country,
      } as CatalogEntry).kind;
    expect(kind("MANGA", "JP")).toBe("manga");
    expect(kind("MANGA", "CN")).toBe("manhua");
    expect(kind("NOVEL", "KR")).toBe("novel");
    expect(kind("ONE_SHOT")).toBe("oneShot");
    expect(kind("")).toBe("");
  });

  it("keeps on an edit what the form can't name", () => {
    const existing = {
      id: 3,
      title: { userPreferred: "Example Romaji", english: "Example English" },
      format: "LIGHT_NOVEL",
      countryOfOrigin: "TW",
    } as CatalogEntry;
    const entry = entryFrom(
      { ...formFrom(existing), native: "Example Native" },
      { id: 3, existing, now: 2 },
    );
    expect(entry).toMatchObject({
      title: { english: "Example English", native: "Example Native" },
      synonyms: ["Example Romaji"],
      format: "LIGHT_NOVEL",
      countryOfOrigin: "TW",
    });
    const manhwa = entryFrom(
      { ...formFrom(existing), kind: "manhwa" },
      { id: 3, existing, now: 2 },
    );
    expect(manhwa).toMatchObject({ format: "MANGA", countryOfOrigin: "KR" });
  });

  it("leaves every field the user didn't change as the entry had it", () => {
    const existing = {
      id: 4,
      title: { userPreferred: "Example", romaji: "Example" },
      synonyms: ["A, the B"],
      coverImage: { extraLarge: "x", large: "l", medium: "m" },
      isAdult: false,
      chapters: "unknown",
      updatedAt: 1,
    } as CatalogEntry;
    const form = { ...formFrom(existing), description: "New." };
    expect(formErrors(form, existing)).toEqual({});
    expect(entryFrom(form, { id: 4, existing, now: 2 })).toEqual({
      ...existing,
      type: "MANGA",
      description: "New.",
      updatedAt: 2,
    });
  });

  it("opens an entry whose title isn't text", () => {
    const existing = {
      id: 5,
      title: { userPreferred: "86", romaji: 86 },
    } as unknown as CatalogEntry;
    expect(formErrors(formFrom(existing), existing)).toEqual({});
  });

  it("hands out a new form each time", () => {
    const form = emptyForm("Example");
    form.start.year = "2020";
    expect(emptyForm().start.year).toBe("");
    expect(form.end.year).toBe("");
  });

  it("saves links as read, and only whole numbers", () => {
    const entry = entryFrom(
      { ...emptyForm("Example"), cover: " https://example.com/a b.jpg " },
      { id: 1, now: 1 },
    );
    expect(entry.coverImage).toEqual({
      extraLarge: "https://example.com/a%20b.jpg",
      large: "https://example.com/a%20b.jpg",
    });
    const errors = formErrors({
      ...emptyForm("Example"),
      cover: "https:example.com/c.jpg",
      chapters: "9".repeat(400),
      start: { year: "2020", month: "", day: "15" },
      status: "SOMETIMES",
    });
    expect(Object.keys(errors).sort()).toEqual([
      "chapters",
      "cover",
      "start",
      "status",
    ]);
  });

  it("refuses a missing title and values that can't be right", () => {
    const errors = formErrors({
      ...emptyForm("  "),
      cover: "ftp://example.com/cover.jpg",
      chapters: "2.5",
      volumes: "-1",
      start: { year: "20", month: "13", day: "32" },
      siteUrl: "not a link",
    });
    expect(Object.keys(errors).sort()).toEqual([
      "chapters",
      "cover",
      "english",
      "siteUrl",
      "start",
      "volumes",
    ]);
  });

  it("says what is wrong with a date", () => {
    const at = (year: string, month = "", day = "") => ({ year, month, day });
    const problem = (...date: Parameters<typeof at>) =>
      dateProblem(at(...date));
    expect(problem("")).toBeUndefined();
    expect(problem("2020")).toBeUndefined();
    expect(problem("2020", "2")).toBeUndefined();
    expect(problem("2024", "2", "29")).toBeUndefined();
    expect(problem("20")).toEqual(["year", "Use a year like 2020"]);
    expect(problem("", "5")).toEqual(["year", "Add the year"]);
    expect(problem("2020", "13")?.[0]).toBe("month");
    expect(problem("2020", "", "15")).toEqual(["month", "Add the month"]);
    for (const day of ["0", "31", "x"])
      expect(problem("2023", "2", day)?.[0]).toBe("day");
    expect(problem("2023", "2", "29")?.[1]).toBe("That day doesn't exist");
  });

  it("refuses an end before the start, on the date the user changed", () => {
    const at = (year: string, month = "", day = "") => ({ year, month, day });
    const check = (start: DateFields, end: DateFields) =>
      formErrors({ ...emptyForm("Example"), start, end });
    expect(check(at("2020"), at("2019"))).toEqual({
      end: "Ends before it starts",
    });
    expect(check(at("2020", "5", "2"), at("2020", "5", "1")).end).toBeDefined();
    // Not known to be earlier: the end's month is missing.
    expect(check(at("2020", "5"), at("2020"))).toEqual({});
    expect(check(at("2020", "5", "2"), at("2020", "5", "2"))).toEqual({});

    const existing = {
      id: 1,
      title: { userPreferred: "Example" },
      startDate: { year: 2010 },
      endDate: { year: 2012 },
    } as CatalogEntry;
    const form = { ...formFrom(existing), start: at("2015") };
    expect(Object.keys(formErrors(form, existing))).toEqual(["start"]);
    const wrong = { ...existing, startDate: { year: 2015 } } as CatalogEntry;
    const other = { ...formFrom(wrong), genres: "Drama" };
    expect(formErrors(other, wrong)).toEqual({});
  });

  it("writes only the user's changes onto an entry a sync changed since", () => {
    const base = {
      id: 7,
      title: { userPreferred: "Example" },
      description: "Old",
      updatedAt: 1,
    } as CatalogEntry;
    const synced = {
      ...base,
      description: "From another device",
      updatedAt: 3,
    };
    const form = { ...formFrom(base), english: "Example Renamed" };
    const entry = entryFrom(form, { id: 7, existing: synced, base, now: 9 });
    expect(entry.description).toBe("From another device");
    expect(entry.title.userPreferred).toBe("Example Renamed");
  });
});
