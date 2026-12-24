import { isNetworkError } from "@/graphql/utils";
import { TrackerAuthError, TrackerBusyError } from "./request";

/** Why a sign-in failed, in words that never repeat what was typed. */
export function signInError(site: string, error: unknown) {
  if (error instanceof TrackerAuthError) return "Wrong username or password";
  if (error instanceof TrackerBusyError)
    return `${site} is busy. Try again in a minute`;
  if (isNetworkError(error)) return `Couldn't reach ${site}`;
  return "Couldn't sign in. Try again later";
}
