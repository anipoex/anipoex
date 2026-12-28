import { useLocalSearchParams } from "expo-router";
import { AddManga } from "./add-manga";

/** The sheet, started over when a link opens it on top of itself. */
export function AddMangaRoute() {
  // A link to the sheet while it's on top only changes its params.
  const { edit, title, list } = useLocalSearchParams<Record<string, string>>();
  return <AddManga key={edit ?? `${title ?? ""}|${list ?? ""}`} />;
}
