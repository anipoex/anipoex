import { router } from "expo-router";
import { setSort } from "@/features/manga/state/list-options";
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

/** The Manga tab, Reading, newest update first. */
export function openRecent() {
  setSort({ by: "updated", ascending: false });
  router.navigate("/(tabs)/(manga)/manga");
}
