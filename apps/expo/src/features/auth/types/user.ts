import type { ScoreFormat } from "@/graphql/types.generated";

/** Normalized across providers */
export type User = {
  id: number;
  name: string;
  avatarUrl: string | null;
  /** The scale the user's scores are stored in; null until fetched. */
  scoreFormat: ScoreFormat | null;
};
