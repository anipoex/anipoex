import type { KeyArgsFunction } from "@apollo/client/cache";
import { ServerError } from "@apollo/client/errors";
import {
  getStoreKeyName,
  storeKeyNameFromField,
} from "@apollo/client/utilities/internal";
import { type FieldNode, Kind, valueFromASTUntyped } from "graphql";

// React Native, Chrome, Safari and Firefox word a failed fetch differently
const FETCH_FAILURES = new Set([
  "Network request failed",
  "Failed to fetch",
  "Load failed",
  "NetworkError when attempting to fetch resource.",
]);

/** No server answered: what `fetchOrNetworkError` turns a rejected fetch into. */
export class NetworkError extends Error {
  name = "NetworkError";
}

/**
 * A link that's up but carries nothing (no signal, a captive portal) never
 * settles a fetch: without a limit nothing ever reads as offline.
 */
const REQUEST_TIMEOUT_MS = 30_000;

/**
 * An HTTP error resolves, so a rejection means no server answered: expo/fetch's
 * `FetchError` names nothing a check could rely on. A timeout counts as no answer.
 */
function fetchWithin(
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  // React Native has no AbortSignal.any or AbortSignal.timeout.
  const controller = new AbortController();
  const caller = init?.signal;
  const forward = () => controller.abort();
  if (caller?.aborted) controller.abort();
  else caller?.addEventListener("abort", forward);
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  return fetch(input, { ...init, signal: controller.signal })
    .catch((error: unknown) => {
      if (timedOut)
        throw new NetworkError(`No answer in ${timeoutMs / 1000}s`, {
          cause: error,
        });
      if (caller?.aborted) throw error;
      throw new NetworkError(
        error instanceof Error ? error.message : String(error),
        { cause: error },
      );
    })
    .finally(() => {
      clearTimeout(timer);
      caller?.removeEventListener("abort", forward);
    });
}

// Cast: `typeof fetch` also carries Bun's `preconnect` in this repo's types.
export const fetchOrNetworkError = fetchWithin as typeof fetch &
  typeof fetchWithin;

/** A dropped connection, not an answer from the server (GraphQL or HTTP error). */
export function isNetworkError(error: unknown): boolean {
  if (error instanceof NetworkError) return true;
  if (error instanceof TypeError) return FETCH_FAILURES.has(error.message);
  return typeof error === "object" && error !== null && "networkError" in error;
}

/**
 * Worth sending again later: no answer, AniList's rate limit, or its server
 * failing. Anything else (a refused change) would fail the same way again.
 */
export function isTransient(error: unknown): boolean {
  if (isNetworkError(error)) return true;
  if (!ServerError.is(error)) return false;
  return error.statusCode === 429 || error.statusCode >= 500;
}

/**
 * Worth asking once more: no answer while AniList is `reachable`, or its server
 * failing. A 4xx (a refused token, the rate limit) would only fail again.
 */
export function shouldRetry(
  error: unknown,
  reachable: () => Promise<boolean>,
): boolean | Promise<boolean> {
  if (isNetworkError(error)) return reachable();
  return !ServerError.is(error) || error.statusCode >= 500;
}

const RATE_LIMIT_WAIT_MS = 60_000;

/** How long AniList asks to wait after its rate limit; undefined for any other error. */
export function rateLimitWait(error: unknown): number | undefined {
  if (!ServerError.is(error) || error.statusCode !== 429) return;
  const seconds = Number(error.response.headers.get("Retry-After"));
  return seconds > 0 ? seconds * 1000 : RATE_LIMIT_WAIT_MS;
}

// One wait for every background sender (the queue, Home's sections): a 429
// to one means AniList refuses them all.
let held = 0;

/** Until when background sends wait out AniList's rate limit; 0 when free. */
export const heldUntil = () => held;

/** Holds background sends for `ms`, or keeps a longer hold; returns its end. */
export function holdFor(ms: number) {
  held = Math.max(held, Date.now() + ms);
  return held;
}

/**
 * Lifts the hold that ended at `until`, unless a later 429 extended it: a
 * timer can fire a little early, and the sender it wakes must not skip.
 */
export function endHold(until: number) {
  if (held === until) held = 0;
}

/**
 * Toasts unless the operation asks for silence (`silent`, or a test of the
 * error), a query only lost the connection, or a `queueOffline` mutation failed
 * in a way a later send passes.
 */
export function shouldToast(
  context: Readonly<Record<string, unknown>>,
  error: unknown,
  isQuery: boolean,
): boolean {
  const { silent } = context;
  if (typeof silent === "function" ? silent(error) : silent) return false;
  if (isQuery) return !isNetworkError(error);
  return !(context.queueOffline && isTransient(error));
}

// Lists whose `Page` must be keyed by the list's own arguments too.
const KEYED_LISTS = new Set(["threads", "threadComments"]);

/**
 * Keys a thread list's `Page` by the list's arguments: two threads' page 1
 * would otherwise share one `pageInfo`. Other pages keep Apollo's own key.
 */
export const pageKeyArgs: KeyArgsFunction = (args, { field, variables }) => {
  const list = field?.selectionSet?.selections.find(
    (node): node is FieldNode =>
      node.kind === Kind.FIELD && KEYED_LISTS.has(node.name.value),
  );
  // Apollo's own default, from its internals: a falsy key merges every page.
  if (!list)
    return field
      ? storeKeyNameFromField(field, variables)
      : getStoreKeyName("Page", args);
  const listArgs = Object.fromEntries(
    (list.arguments ?? []).map((arg) => [
      arg.name.value,
      valueFromASTUntyped(arg.value, variables),
    ]),
  );
  return `Page:${JSON.stringify({ ...args, [list.name.value]: listArgs })}`;
};
