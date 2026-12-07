import { ServerError } from "@apollo/client/errors";
import { observable } from "@legendapp/state";
import { onReconnect } from "@/state/network";
import { session$ } from "@/state/session";
import { noop } from "@/utils/utils";
import { anilist } from "../trackers/anilist";

/**
 * The viewer's load. `failed` is "refused" when AniList turned the token
 * down, "unreachable" for anything else, which trying again may get past.
 */
export const viewer$ = observable({
  loading: false,
  failed: undefined as "unreachable" | "refused" | undefined,
});

/** AniList's answer to a bad or expired token; a block page's 403 isn't one. */
const refusesToken = (error: unknown) =>
  ServerError.is(error) &&
  (error.statusCode === 400 || error.statusCode === 401);

// A new account starts clean: the last one's failure isn't its own
session$.token.onChange(() => viewer$.failed.set(undefined));

let pending: { token: string | undefined; load: Promise<void> } | undefined;

/** Loads the signed-in viewer; rejects with AniList's error. */
export function loadViewer(): Promise<void> {
  const token = session$.token.peek();
  if (pending && pending.token === token) return pending.load;
  const current: NonNullable<typeof pending> = { token, load: run() };
  pending = current;
  return current.load;

  async function run() {
    viewer$.loading.set(true);
    // Signed out or into another account meanwhile: this answer isn't theirs
    const stale = () => session$.token.peek() !== token;
    try {
      const user = await anilist.fetchViewer();
      if (stale()) return;
      session$.user.set(user);
      viewer$.failed.set(undefined);
    } catch (error) {
      if (!stale())
        viewer$.failed.set(refusesToken(error) ? "refused" : "unreachable");
      throw error;
    } finally {
      if (pending === current) {
        pending = undefined;
        viewer$.loading.set(false);
      }
    }
  }
}

/**
 * Loads a viewer that's missing (the first sign-in failed) or was persisted
 * before `scoreFormat` existed: without it the score stays disabled. A refused
 * token waits for a new sign-in or launch: asking again gets the same answer.
 */
export function refreshViewer() {
  if (!session$.token.peek() || session$.user.peek()?.scoreFormat) return;
  if (viewer$.failed.peek() === "refused") return;
  loadViewer().catch(noop);
}

onReconnect(refreshViewer);
