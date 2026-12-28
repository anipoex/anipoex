import { ServerError } from "@apollo/client/errors";

/** AniList answers a removed thread with a 404. */
export const isGone = (error: unknown) =>
  ServerError.is(error) && error.statusCode === 404;
