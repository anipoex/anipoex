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
 * A route's path from its file name: `manga/[id]/index` and `{ id: 1 }`
 * give `/manga/1`.
 */
export function routePath(route: Route) {
  const params = (route.params ?? {}) as Record<string, unknown>;
  return `/${route.name
    .replace(/\[(\w+)\]/g, (_, key: string) => String(params[key]))
    .replace(/\/?index$/, "")}`;
}

/** A notification's URL as an app path; Activity's old path takes its new one. */
export const linkHref = (url: string) =>
  url
    .replace(/^[\w+.-]+:\/\//, "/")
    .replace(/^\/settings\/activity(?=$|\?)/, "/activity");
