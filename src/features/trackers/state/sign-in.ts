import { trackerOf } from "../registry";
import type { TrackerId } from "../tracker";
import { accountOf } from "./account";
import { perTracker } from "./per-tracker";
import { forgetSends } from "./sends";

/** `count` is bumped to make a sign-in still running keep nothing. */
const runOf = perTracker(() => ({ count: 0 }));

/** Drops a sign-in still running: its form closed. */
export function cancelSignIn(id: TrackerId) {
  runOf(id).count++;
}

/** Ends the session on the site; the token is forgotten whether it answers. */
const endSession = (id: TrackerId, token: string, fetchFn?: typeof fetch) =>
  void trackerOf(id)
    .signOut(token, fetchFn)
    .catch(() => {});

/** Signs in on the site; of what was typed, only the name can be kept. */
export async function signIn(
  id: TrackerId,
  username: string,
  password: string,
  fetchFn?: typeof fetch,
) {
  const run = runOf(id);
  const started = run.count;
  const { token, name } = await trackerOf(id).signIn(
    username,
    password,
    fetchFn,
  );
  if (started !== run.count) {
    endSession(id, token, fetchFn);
    throw new Error("Signed out");
  }
  const account$ = accountOf(id);
  // What waited since the last session ended belongs to that account's list.
  const last = account$.user.peek()?.name;
  if (last?.toLowerCase() !== name.toLowerCase()) forgetSends(id);
  account$.user.set({ name });
  account$.token.set(token);
}

/** Forgets the account at once, then ends its session on the site. */
export function signOut(id: TrackerId, fetchFn?: typeof fetch) {
  cancelSignIn(id);
  const account$ = accountOf(id);
  const token = account$.token.peek();
  account$.token.set(undefined);
  account$.user.set(undefined);
  forgetSends(id);
  if (token) endSession(id, token, fetchFn);
}
