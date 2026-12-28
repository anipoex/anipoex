import { MediaListStatus } from "@/graphql/types.generated";

export type StatusTone = "primary" | "success" | "warning" | "info" | "muted";

export const TONES: Record<MediaListStatus, StatusTone> = {
  [MediaListStatus.Current]: "primary",
  [MediaListStatus.Repeating]: "primary",
  [MediaListStatus.Completed]: "success",
  [MediaListStatus.Paused]: "warning",
  [MediaListStatus.Planning]: "info",
  [MediaListStatus.Dropped]: "muted",
};
