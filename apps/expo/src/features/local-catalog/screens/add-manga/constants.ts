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
  placeholder: string;
  input?: "url" | "number" | "lines";
};

const LINK = "https://…";

export const COVER_FIELD: TextField = {
  key: "cover",
  label: "Cover image URL",
  placeholder: LINK,
  input: "url",
};

export const TITLE_FIELDS: TextField[] = [
  {
    key: "english",
    label: "English title",
    placeholder: "As published in English",
  },
  { key: "romaji", label: "Romaji title", placeholder: "Shingeki no Kyojin" },
  { key: "native", label: "Native title", placeholder: "進撃の巨人" },
];

export const PREFERRED: { value: MangaForm["preferred"]; label: string }[] = [
  { value: "english", label: "English" },
  { value: "romaji", label: "Romaji" },
  { value: "native", label: "Native" },
];

export const SYNONYMS_FIELD: TextField = {
  key: "synonyms",
  label: "Other titles",
  placeholder: "One per line",
  input: "lines",
};

export const COUNT_FIELDS: TextField[] = [
  { key: "chapters", label: "Chapters", placeholder: "120", input: "number" },
  { key: "volumes", label: "Volumes", placeholder: "12", input: "number" },
];

export const MORE_FIELDS: TextField[] = [
  { key: "genres", label: "Genres", placeholder: "Action, Drama, Fantasy" },
  { key: "banner", label: "Banner image URL", placeholder: LINK, input: "url" },
  { key: "siteUrl", label: "Website", placeholder: LINK, input: "url" },
  {
    key: "description",
    label: "Description",
    placeholder: "What it's about",
    input: "lines",
  },
];

export const DATE_FIELDS = [
  { key: "start", label: "Started" },
  { key: "end", label: "Ended" },
] as const;

/** Every field Save can refuse, as the form lays them out. */
export const CHECKED_FIELDS = [
  ...TITLE_FIELDS,
  COVER_FIELD,
  ...COUNT_FIELDS,
  ...DATE_FIELDS,
  ...MORE_FIELDS,
].map(({ key }) => key);

export const DATE_PARTS = [
  { part: "year", label: "Year", placeholder: "YYYY", length: 4 },
  { part: "month", label: "Month", placeholder: "MM", length: 2 },
  { part: "day", label: "Day", placeholder: "DD", length: 2 },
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
