import { isNetworkError } from "@/graphql/utils";
import { TrackerAuthError, TrackerBusyError } from "../../utils/request";

/** Why a sign-in failed, in words that never repeat what was typed. */
export function signInError(error: unknown) {
  if (error instanceof TrackerAuthError) return "Wrong username or password";
  if (error instanceof TrackerBusyError)
    return "MangaUpdates is busy. Try again in a minute";
  if (isNetworkError(error)) return "Couldn't reach MangaUpdates";
  return "Couldn't sign in. Try again later";
}
