import { MediaStatus } from "@/graphql/types.generated";
import type { CatalogEntry } from "./files";
import { preferredOf, shownTitle, TITLES, type TitleKey } from "./shown-title";

/** What a manga is, as the form asks: its format and, for manga, its country. */
export type MangaKind =
  | ""
  | "manga"
  | "manhwa"
  | "manhua"
  | "novel"
  | "oneShot";

export type DateFields = { year: string; month: string; day: string };

/**
 * The add-a-manga form, as typed. One of the three titles is required; the
 * rest are the extension's catalog fields, optional.
 */
export interface MangaForm {
  english: string;
  romaji: string;
  native: string;
  /** Which of the three is shown; a blank one falls back to the others. */
  preferred: TitleKey;
  /** One per line: a title can hold a comma. */
  synonyms: string;
  cover: string;
  banner: string;
  description: string;
  /** Comma-separated. */
  genres: string;
  kind: MangaKind;
  /** AniList's media status, or "" for none. */
  status: string;
  chapters: string;
  volumes: string;
  start: DateFields;
  end: DateFields;
  adult: boolean;
  siteUrl: string;
}

type Field = keyof MangaForm;
const isTitle = (key: Field): key is TitleKey =>
  (TITLES as readonly Field[]).includes(key);
export type FormErrors = Partial<Record<Field, string>>;

const KINDS: Record<Exclude<MangaKind, "">, [string, string | undefined]> = {
  manga: ["MANGA", "JP"],
  manhwa: ["MANGA", "KR"],
  manhua: ["MANGA", "CN"],
  novel: ["NOVEL", undefined],
  oneShot: ["ONE_SHOT", undefined],
};

const STATUSES: string[] = Object.values(MediaStatus);

const noDate = (): DateFields => ({ year: "", month: "", day: "" });

/** A new form, `title` (a search's text) in its first field. */
export const emptyForm = (title = ""): MangaForm => ({
  english: title,
  romaji: "",
  native: "",
  preferred: "english",
  synonyms: "",
  cover: "",
  banner: "",
  description: "",
  genres: "",
  kind: "",
  status: "",
  chapters: "",
  volumes: "",
  start: noDate(),
  end: noDate(),
  adult: false,
  siteUrl: "",
});

const str = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";
const list = (value: unknown, separator: string) =>
  Array.isArray(value)
    ? value.filter((v) => typeof v === "string").join(separator)
    : "";
const record = (value: unknown) =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};
const dateFields = (value: unknown): DateFields => {
  const d = record(value);
  return { year: str(d.year), month: str(d.month), day: str(d.day) };
};

function kindOf(format: unknown, country: unknown): MangaKind {
  if (format === "NOVEL") return "novel";
  if (format === "ONE_SHOT") return "oneShot";
  if (format !== "MANGA") return "";
  return country === "KR" ? "manhwa" : country === "CN" ? "manhua" : "manga";
}

/** The form filled from a catalog entry, to edit it. */
export function formFrom(entry: CatalogEntry): MangaForm {
  const title = entry.title;
  const cover = record(entry.coverImage);
  return {
    english: str(title.english),
    romaji: str(title.romaji),
    native: str(title.native),
    preferred: preferredOf(title),
    synonyms: list(entry.synonyms, "\n"),
    cover: str(cover.extraLarge ?? cover.large ?? cover.medium),
    banner: str(entry.bannerImage),
    description: str(entry.description),
    genres: list(entry.genres, ", "),
    kind: kindOf(entry.format, entry.countryOfOrigin),
    status: str(entry.status),
    chapters: str(entry.chapters),
    volumes: str(entry.volumes),
    start: dateFields(entry.startDate),
    end: dateFields(entry.endDate),
    adult: entry.isAdult === true,
    siteUrl: str(entry.siteUrl),
  };
}

/** The fields that differ from the entry's, or from an empty form. */
export const changedFields = (form: MangaForm, existing?: CatalogEntry) => {
  const base = existing ? formFrom(existing) : emptyForm();
  return (Object.keys(form) as Field[]).filter(
    (key) => JSON.stringify(form[key]) !== JSON.stringify(base[key]),
  );
};

const text = (value: string) => value.trim() || undefined;
const url = (value: string) =>
  value.trim() ? new URL(value.trim()).href : undefined;
const whole = (value: string) => {
  const n = Number(value.trim());
  return value.trim() && Number.isSafeInteger(n) ? n : undefined;
};
const items = (value: string, separator: string) => {
  const out = value
    .split(separator)
    .map((v) => v.trim())
    .filter(Boolean);
  return out.length > 0 ? out : undefined;
};
const date = (d: DateFields) => {
  const out = { year: whole(d.year), month: whole(d.month), day: whole(d.day) };
  return Object.values(out).some((v) => v !== undefined) ? out : undefined;
};

/** The entry keys each field writes, `undefined` to leave a key out. */
const WRITERS: { [K in Field]: (form: MangaForm) => Record<string, unknown> } =
  {
    // Titles go through `titleOf`.
    english: () => ({}),
    romaji: () => ({}),
    native: () => ({}),
    preferred: () => ({}),
    synonyms: (f) => ({ synonyms: items(f.synonyms, "\n") }),
    // A new cover drops the old one's other sizes and color.
    cover: (f) => {
      const cover = url(f.cover);
      return { coverImage: cover && { extraLarge: cover, large: cover } };
    },
    banner: (f) => ({ bannerImage: url(f.banner) }),
    description: (f) => ({ description: text(f.description) }),
    genres: (f) => ({ genres: items(f.genres, ",") }),
    kind: (f) => {
      const [format, countryOfOrigin] = f.kind ? KINDS[f.kind] : [];
      return { format, countryOfOrigin };
    },
    status: (f) => ({ status: text(f.status) }),
    chapters: (f) => ({ chapters: whole(f.chapters) }),
    volumes: (f) => ({ volumes: whole(f.volumes) }),
    start: (f) => ({ startDate: date(f.start) }),
    end: (f) => ({ endDate: date(f.end) }),
    adult: (f) => ({ isAdult: f.adult || undefined }),
    siteUrl: (f) => ({ siteUrl: url(f.siteUrl) }),
  };

/** `old` with the changed titles, showing the preferred one. */
function titleOf(
  form: MangaForm,
  changed: Field[],
  old?: CatalogEntry["title"],
): CatalogEntry["title"] {
  const out = { ...old };
  for (const key of changed.filter(isTitle)) {
    const value = text(form[key]);
    if (value) out[key] = value;
    else delete out[key];
  }
  // Unchanged, the choice is the entry's own, which a sync may have moved.
  const preferred =
    old && !changed.includes("preferred") ? preferredOf(old) : form.preferred;
  const userPreferred =
    shownTitle({ ...out, userPreferred: out[preferred] }) ?? old?.userPreferred;
  return { ...out, userPreferred };
}

/**
 * The catalog entry for a valid form, stamped `now`. An edit writes only the
 * fields changed from `base` (the entry the form opened with) onto `existing`.
 */
export function entryFrom(
  form: MangaForm,
  {
    id,
    existing,
    base = existing,
    now = Date.now(),
  }: {
    id: number;
    existing?: CatalogEntry;
    base?: CatalogEntry;
    now?: number;
  },
): CatalogEntry {
  const out: Record<string, unknown> = { ...existing, id, type: "MANGA" };
  const changed = changedFields(form, base);
  for (const key of changed)
    for (const [k, v] of Object.entries(WRITERS[key](form)))
      if (v === undefined) delete out[k];
      else out[k] = v;
  if (changed.includes("preferred") || changed.some(isTitle)) {
    const old = existing?.title;
    const title = titleOf(form, changed, old);
    out.title = title;
    const shown = old?.userPreferred;
    const others = Array.isArray(out.synonyms) ? out.synonyms : [];
    // A shown title that was in no field would be lost with the new one.
    if (
      shown &&
      title.userPreferred !== shown &&
      !others.includes(shown) &&
      !TITLES.some((key) => old[key] === shown || title[key] === shown)
    )
      out.synonyms = [...others, shown];
  }
  out.updatedAt = now;
  return out as CatalogEntry;
}

const isUrl = (value: string) => {
  if (!value.trim()) return true;
  if (!/^https?:\/\//i.test(value.trim())) return false;
  try {
    new URL(value.trim());
    return true;
  } catch {
    return false;
  }
};
const isCount = (value: string) =>
  !value.trim() || /^\d{1,9}$/.test(value.trim());
const inRange = (value: string, min: number, max: number) =>
  !value.trim() || (isCount(value) && +value >= min && +value <= max);

/** What's wrong with a date, and the part to fix. */
export function dateProblem({
  year,
  month,
  day,
}: DateFields): [part: keyof DateFields, message: string] | undefined {
  if (!inRange(year, 1800, 2200)) return ["year", "Use a year like 2020"];
  if (!inRange(month, 1, 12)) return ["month", "Use a month from 1 to 12"];
  if (!year.trim() && (month.trim() || day.trim()))
    return ["year", "Add the year"];
  if (!month.trim() && day.trim()) return ["month", "Add the month"];
  // Day 0 of the next month is this month's last.
  if (!inRange(day, 1, new Date(+year, +month, 0).getDate()))
    return ["day", "That day doesn't exist"];
}

/** Whether `end` is before `start`, as far as both say. */
function endsFirst(start: DateFields, end: DateFields) {
  for (const part of ["year", "month", "day"] as const) {
    const [from, to] = [whole(start[part]), whole(end[part])];
    if (from === undefined || to === undefined) return false;
    if (from !== to) return to < from;
  }
  return false;
}

const link = (value: string) =>
  isUrl(value) ? undefined : "Use a web address (https://…)";
const count = (value: string) =>
  isCount(value) ? undefined : "Use a whole number";
const CHECKS: Partial<Record<Field, (f: MangaForm) => string | undefined>> = {
  cover: (f) => link(f.cover),
  banner: (f) => link(f.banner),
  siteUrl: (f) => link(f.siteUrl),
  status: (f) =>
    !f.status || STATUSES.includes(f.status) ? undefined : "Pick a status",
  chapters: (f) => count(f.chapters),
  volumes: (f) => count(f.volumes),
  start: (f) => dateProblem(f.start)?.[1],
  end: (f) => dateProblem(f.end)?.[1],
};

/**
 * What's wrong with each field the user changed, by field; empty when the
 * form can be saved. A field left as the entry had it is never refused.
 */
export function formErrors(
  form: MangaForm,
  existing?: CatalogEntry,
): FormErrors {
  const errors: FormErrors = {};
  const changed = changedFields(form, existing);
  const titled = TITLES.some((key) => form[key].trim());
  // An entry that came with none (only its shown title) can stay so.
  if (!titled && (!existing || changed.some(isTitle)))
    errors.english = "Give it at least one title";
  for (const key of changed) {
    const error = CHECKS[key]?.(form);
    if (error) errors[key] = error;
  }
  if (!errors.start && !errors.end && endsFirst(form.start, form.end)) {
    if (changed.includes("end")) errors.end = "Ends before it starts";
    else if (changed.includes("start")) errors.start = "Starts after it ends";
  }
  return errors;
}
