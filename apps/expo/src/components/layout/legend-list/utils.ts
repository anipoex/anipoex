import { DETAIL_SHEETS } from "@/features/manga/utils/source-list-href";

/** Every route the web stack draws as a `transparentModal` over a screen. */
const SHEET_ROUTES: string[] = [
  ...Object.values(DETAIL_SHEETS),
  "manga/add",
  "manga/custom-lists",
  "extensions/repos",
];

/** Whether the stack's top is a sheet right over the route `key`. */
export function isUnderSheet(
  { routes, index }: { routes: { key: string; name: string }[]; index: number },
  key: string,
) {
  return (
    routes[index - 1]?.key === key && SHEET_ROUTES.includes(routes[index].name)
  );
}
