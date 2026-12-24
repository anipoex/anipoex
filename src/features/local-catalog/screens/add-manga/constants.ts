import type {
  MangaForm,
  MangaKind,
} from "@/features/local-catalog/utils/manga-form";
import { PUBLICATION_STATUSES } from "@/features/manga/constants";
import type { LeaveConfirm } from "@/features/manga/hooks/use-confirm-leave";

export const DISCARD: LeaveConfirm = {
  title: "Discard this manga?",
  confirmLabel: "Discard",
  cancelLabel: "Keep editing",
  destructive: true,
};

export const DISCARD_CHANGES: LeaveConfirm = {
  ...DISCARD,
  title: "Discard your changes?",
};

export const REQUIRED_HINT = "Only one title is needed.";

type TextKey = {
  [K in keyof MangaForm]: MangaForm[K] extends string ? K : never;
}[keyof MangaForm];

/** A text field of the form. */
export type TextField = {
  key: Exclude<TextKey, "preferred" | "kind" | "status">;
  label: string;
  input?: "url" | "number" | "lines";
};

export const COVER_FIELD: TextField = {
  key: "cover",
  label: "Cover image URL",
  input: "url",
};

export const TITLE_FIELDS: TextField[] = [
  { key: "english", label: "English title" },
  { key: "romaji", label: "Romaji title" },
  { key: "native", label: "Native title" },
];

export const PREFERRED: { value: MangaForm["preferred"]; label: string }[] = [
  { value: "english", label: "English" },
  { value: "romaji", label: "Romaji" },
  { value: "native", label: "Native" },
];

export const SYNONYMS_FIELD: TextField = {
  key: "synonyms",
  label: "Other titles, one per line",
  input: "lines",
};

export const COUNT_FIELDS: TextField[] = [
  { key: "chapters", label: "Chapters", input: "number" },
  { key: "volumes", label: "Volumes", input: "number" },
];

export const MORE_FIELDS: TextField[] = [
  { key: "genres", label: "Genres, comma-separated" },
  { key: "banner", label: "Banner image URL", input: "url" },
  { key: "siteUrl", label: "Website", input: "url" },
  { key: "description", label: "Description", input: "lines" },
];

export const DATE_FIELDS = [
  { key: "start", label: "Started" },
  { key: "end", label: "Ended" },
] as const;

export const DATE_PARTS = [
  { part: "year", label: "Year", length: 4 },
  { part: "month", label: "Month", length: 2 },
  { part: "day", label: "Day", length: 2 },
] as const;

export const KINDS: { value: MangaKind; label: string }[] = [
  { value: "", label: "Not set" },
  { value: "manga", label: "Manga" },
  { value: "manhwa", label: "Manhwa" },
  { value: "manhua", label: "Manhua" },
  { value: "novel", label: "Novel" },
  { value: "oneShot", label: "One shot" },
];

export const RELEASES: { value: string; label: string }[] = [
  { value: "", label: "Not set" },
  ...Object.entries(PUBLICATION_STATUSES).map(([value, label]) => ({
    value,
    label,
  })),
];
