import { upgradeMangaPath } from "@/features/manga/utils/manga-key";

interface Route {
  name: string;
  params?: object;
  state?: State;
}

interface State {
  index?: number;
  routes: Route[];
}

/** The focused stack's screens up to the one on screen, bottom first. */
export function focusedRoutes(state: State): Route[] {
  const routes = state.routes.slice(
    0,
    (state.index ?? state.routes.length - 1) + 1,
  );
  const child = routes.at(-1)?.state;
  return child ? focusedRoutes(child) : routes;
}

/**
 * A route's path from its file name: `manga/[source]/[id]/index` and
 * `{ source: "anilist", id: 1 }` give `/manga/anilist/1`.
 */
export function routePath(route: Route) {
  const params = (route.params ?? {}) as Record<string, unknown>;
  return `/${route.name
    .replace(/\[(\w+)\]/g, (_, key: string) => String(params[key]))
    .replace(/\/?index$/, "")}`;
}

/** A notification's URL as an app path; old paths take their new ones. */
export const linkHref = (url: string) =>
  upgradeMangaPath(
    url
      .replace(/^[\w+.-]+:\/\//, "/")
      .replace(/^\/settings\/activity(?=$|\?)/, "/activity"),
  );
