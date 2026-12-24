export const TITLES = ["english", "romaji", "native"] as const;
export type TitleKey = (typeof TITLES)[number];

/** The stored title to show, else the first one there is. */
export const shownTitle = (title: Record<string, unknown>) =>
  ["userPreferred", ...TITLES]
    .map((field) => title[field])
    .find((t): t is string => typeof t === "string" && !!t.trim());

/**
 * The choice an entry's shown title reads back as, like the catalog's other
 * form; English when it is in no field.
 * @see https://github.com/Carloss616/seanime-extensions/blob/main/src/plugins/local-catalog-manager/utils/form-entry.ts
 */
export function preferredOf(title: Record<string, unknown>): TitleKey {
  const shown = title.userPreferred;
  if (shown && shown === title.romaji) return "romaji";
  if (shown && shown === title.native) return "native";
  return "english";
}
