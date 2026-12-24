import { UserTitleLanguage } from "@/graphql/types.generated";

const FIELDS = ["english", "romaji", "native"] as const;
type TitleField = (typeof FIELDS)[number];

/** The title field a language names; its stylised variant reads the same one. */
export const titleField = (
  language: UserTitleLanguage = UserTitleLanguage.Romaji,
) => language.replace("_STYLISED", "").toLowerCase() as TitleField;

/**
 * The title to show in the viewer's title language, else the first one there
 * is; `userPreferred` alone names a title whose language isn't known.
 */
export function shownTitle(
  title: Record<string, unknown>,
  language?: UserTitleLanguage,
) {
  return [titleField(language), ...FIELDS, "userPreferred"]
    .map((field) => title[field])
    .find((t): t is string => typeof t === "string" && !!t.trim());
}
