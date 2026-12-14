import {
  ApolloClient,
  ApolloLink,
  HttpLink,
  InMemoryCache,
  Observable,
} from "@apollo/client";
import { SetContextLink } from "@apollo/client/link/context";
import { ErrorLink } from "@apollo/client/link/error";
import { RetryLink } from "@apollo/client/link/retry";
import { CachePersistor } from "apollo3-cache-persist";
import { OperationTypeNode } from "graphql";
import { createMMKV } from "react-native-mmkv";
import { toast } from "@/components/ui/toast";
import { network$, networkAnswered } from "@/state/network";
import { ping } from "@/state/network/system";
import { session$ } from "@/state/session";
import {
  fetchOrNetworkError,
  isNetworkError,
  pageKeyArgs,
  shouldRetry,
  shouldToast,
} from "./utils";

const GRAPHQL_URL = process.env.EXPO_PUBLIC_ANILIST_GRAPHQL_URL;

if (!GRAPHQL_URL) throw new Error("Missing AniList GraphQL URL");

const storage = createMMKV({ id: "apollo-cache" });

export const cache = new InMemoryCache({
  // Without it a fragment on a union member (`HomeActivity`) never matches.
  possibleTypes: {
    ActivityUnion: ["TextActivity", "ListActivity", "MessageActivity"],
    LikeableUnion: [
      "ActivityReply",
      "ListActivity",
      "MessageActivity",
      "TextActivity",
      "Thread",
      "ThreadComment",
    ],
  },
  typePolicies: {
    // A user's avatar has no id: merge the sizes each query asks for
    // (large for the viewer, medium in activity) instead of replacing them.
    UserAvatar: { merge: true },
    // A cover has no id either: a sequel's thumbnail keeps its detail's sizes.
    MediaCoverImage: { merge: true },
    // Nor has a Page: a later query with other fields completes it.
    Page: { merge: true },
    Query: {
      fields: {
        Page: { keyArgs: pageKeyArgs },
        // A thread opened from its row reads the row's cached Thread.
        Thread: {
          read: (_, { args, toReference }) =>
            toReference({ __typename: "Thread", id: args?.id }),
        },
      },
    },
    // A detail asks for the year, a recommendation for the whole date.
    FuzzyDate: { merge: true },
    // The viewer asks for the score format, the manga list for custom lists.
    MediaListOptions: { merge: true },
    // AniList drops expired ranks, so a fresh list can be shorter than the
    // persisted one; its items are normalized, so replacing loses nothing.
    Media: { fields: { rankings: { merge: false } } },
  },
});

// One failed request isn't offline (one left hanging when the app was
// suspended fails as it resumes): a ping decides.
const reportingFetch = ((input, init) =>
  fetchOrNetworkError(input, init).then(
    (res) => {
      networkAnswered();
      return res;
    },
    (error: unknown) => {
      if (isNetworkError(error)) void ping();
      throw error;
    },
  )) as typeof fetch;

const authLink = new SetContextLink((prevContext) => {
  const token = session$.token.peek();

  return {
    headers: {
      ...prevContext.headers,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      Accept: "application/graphql-response+json",
    },
  };
});

// A dropped request retries only if its ping finds AniList: after a timeout, a
// retry would double the wait before a save is kept on the device.
const retryLink = new RetryLink({
  attempts: {
    max: 2,
    // `noRetry`: a write AniList may have taken before the answer was lost.
    retryIf: (error, operation) =>
      !operation.getContext().noRetry &&
      shouldRetry(error, () => ping().then(() => network$.online.peek())),
  },
});

const errorLink = new ErrorLink(({ error, operation }) => {
  const context = operation.getContext();

  if (
    !shouldToast(
      context,
      error,
      operation.operationType === OperationTypeNode.QUERY,
    )
  )
    return;

  const message = context.errorMessage;
  const { operationName, operationType, query, variables } = operation;

  toast.error(typeof message === "string" ? message : error.message, {
    // No Retry for mutations: re-sending here would skip the caller's `update`.
    ...(operationType === OperationTypeNode.QUERY && {
      action: {
        label: "Retry",
        onAction: () =>
          retryQuery({ operationName, query, variables, message }),
      },
    }),
  });
});

const answered = new Set<() => void>();

/** Calls `listener` after each answer from AniList without errors. */
export function onAnswered(listener: () => void) {
  answered.add(listener);
  return () => answered.delete(listener);
}

const answeredLink = new ApolloLink(
  (operation, forward) =>
    new Observable((observer) =>
      forward(operation).subscribe({
        next: (result) => {
          if (!result.errors) for (const listener of answered) listener();
          observer.next(result);
        },
        error: (error) => observer.error(error),
        complete: () => observer.complete(),
      }),
    ),
);

/**
 * Refetches a failed query's watchers, or re-runs it when nothing watches it
 * (a one-off `client.query`).
 */
function retryQuery({
  operationName,
  query,
  variables,
  message,
}: Pick<ApolloLink.Operation, "operationName" | "query" | "variables"> & {
  message: unknown;
}) {
  const watched = [...client.getObservableQueries("active")].some(
    (observable) => observable.queryName === operationName,
  );

  if (watched && operationName) {
    client.refetchQueries({ include: [operationName] });
    return;
  }

  client
    .query({
      query,
      variables,
      fetchPolicy: "network-only",
      context: { errorMessage: message },
    })
    // A second failure toasts through this link; the rejection has no catcher.
    .catch(() => {});
}

export const client = new ApolloClient({
  // Error before retry, so a failure toasts once, not once per attempt.
  link: ApolloLink.from([
    authLink,
    errorLink,
    answeredLink,
    retryLink,
    new HttpLink({ uri: GRAPHQL_URL, fetch: reportingFetch }),
  ]),
  cache,
  devtools: { enabled: __DEV__, name: "anipoex" },
});

// MMKV's localStorage shim throws in web's Node render, which persists nothing.
const hasStorage = typeof window !== "undefined";

const persistor = new CachePersistor({
  cache,
  key: "snapshot",
  storage: {
    getItem: (key) => (hasStorage ? (storage.getString(key) ?? null) : null),
    setItem: (key, value) => {
      if (hasStorage) storage.set(key, String(value));
    },
    removeItem: (key) => {
      if (hasStorage) storage.remove(key);
    },
  },
  // The default 1MB ceiling silently stops persisting once a few lists are in.
  maxSize: false,
  debounce: 2_000,
});

/**
 * Started at import, so the read is in flight before the tree mounts. `gc()`
 * drops results no query reaches, which the snapshot would carry forever.
 */
export const cacheRestored = persistor
  .restore()
  .then(() => void cache.gc())
  .catch((error) => {
    // Never rejects: an unreadable snapshot costs a cold cache, not the boot.
    console.warn(
      "[apollo] failed to restore the persisted cache",
      error instanceof Error ? error.message : error,
    );
  });

/** Drops the live cache and the disk copy: sign-out must forget everything. */
export async function clearCache() {
  await persistor.purge();
  await client.clearStore();
}
