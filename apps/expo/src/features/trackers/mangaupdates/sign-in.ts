import { mangaupdates } from "../definitions";
import { trackerRequest } from "../utils/request";

/** Trades the password for a session token. */
export async function signIn(
  username: string,
  password: string,
  fetchFn?: typeof fetch,
) {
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
  return { token, name: profile?.username ?? username };
}

export const signOut = (token: string, fetchFn?: typeof fetch) =>
  trackerRequest(
    mangaupdates,
    "/account/logout",
    { method: "POST", token },
    fetchFn,
  );
