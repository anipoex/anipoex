import { mangaupdates } from "../definitions";
import { trackerRequest } from "../utils/request";
import { mangaupdatesAccount$ } from "./state/account";
import { forgetSends } from "./state/sends";

/** Bumped to make a sign-in still running keep nothing. */
let run = 0;

/** Drops a sign-in still running: its form closed. */
export function cancelSignIn() {
  run++;
}

/** Ends the session on the site; the token is forgotten whether it answers. */
const endSession = (token: string, fetchFn?: typeof fetch) =>
  void trackerRequest(
    mangaupdates,
    "/account/logout",
    { method: "POST", token },
    fetchFn,
  ).catch(() => {});

/** Trades the password for a session token; only the token is kept. */
export async function signIn(
  username: string,
  password: string,
  fetchFn?: typeof fetch,
) {
  const started = run;
  const res = await trackerRequest<{ context?: { session_token?: string } }>(
    mangaupdates,
    "/account/login",
    { method: "PUT", body: { username, password } },
    fetchFn,
  );
  const token = res?.context?.session_token;
  if (!token) throw new Error("MangaUpdates sent no session");
  // Only for the name's spelling: the sign-in stands without it.
  const profile = await trackerRequest<{ username?: string }>(
    mangaupdates,
    "/account/profile",
    { token },
    fetchFn,
  ).catch(() => undefined);
  if (started !== run) {
    endSession(token, fetchFn);
    throw new Error("Signed out");
  }
  const name = profile?.username ?? username;
  // What waited since the last session ended belongs to that account's list.
  const last = mangaupdatesAccount$.user.peek()?.name;
  if (last?.toLowerCase() !== name.toLowerCase()) forgetSends();
  mangaupdatesAccount$.user.set({ name });
  mangaupdatesAccount$.token.set(token);
}

/** Forgets the account at once, then ends its session on the site. */
export function signOut(fetchFn?: typeof fetch) {
  cancelSignIn();
  const token = mangaupdatesAccount$.token.peek();
  mangaupdatesAccount$.token.set(undefined);
  mangaupdatesAccount$.user.set(undefined);
  forgetSends();
  if (token) endSession(token, fetchFn);
}
