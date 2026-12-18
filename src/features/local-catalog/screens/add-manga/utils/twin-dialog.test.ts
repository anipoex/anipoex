import { expect, it, mock } from "bun:test";
import { mangaKey } from "@/features/manga/utils/manga-key";
import { twinDialog } from "./twin-dialog";

it("keeps the site's id with Add manually, none with another manga", () => {
  const handlers = { close: mock(), open: mock(), keep: mock() };
  const dialog = twinDialog(
    { kind: "anilist", id: "30001", title: "Example" },
    handlers,
  );
  const press = (label: string) =>
    dialog.actions?.find((a) => a.label === label)?.onPress?.();
  press("Use AniList");
  expect(handlers.open).toHaveBeenCalledWith(mangaKey("anilist", 30001));
  press("Add manually");
  expect(handlers.keep).toHaveBeenLastCalledWith({ anilist: "30001" });
  press("It's another manga");
  expect(handlers.keep).toHaveBeenLastCalledWith();
});
