import type { ScoreFormat, UserTitleLanguage } from "@/graphql/types.generated";

/** Normalized across providers */
export type User = {
  id: number;
  name: string;
  avatarUrl: string | null;
  /** The scale the user's scores are stored in; null until fetched. */
  scoreFormat: ScoreFormat | null;
  /** The title AniList shows them; missing until fetched. */
  titleLanguage?: UserTitleLanguage;
};
