import { mangaupdates } from "../definitions";
import type { Tracker } from "../tracker";
import {
  type Listed,
  listOf,
  readListed,
  readRating,
  removeListed,
  saveListed,
  saveRating,
  statusOf,
} from "./list";
import { getSeries, searchSeries } from "./series";
import { signIn, signOut } from "./sign-in";

export const mangaupdatesTracker: Tracker = {
  ...mangaupdates,
  signIn,
  signOut,
  search: searchSeries,
  getSeries,
  read: async (token, series) => {
    const listed = await readListed(token, series);
    return listed && { ...listed, status: statusOf(listed.list) };
  },
  save: (token, series, { status, chapter }, current) =>
    saveListed(
      token,
      series,
      { list: listOf(status), chapter },
      // Handed back as `read` gave it, the list's id and volume included.
      current as Listed | null,
    ),
  remove: removeListed,
  readScore: readRating,
  saveScore: saveRating,
  statusFor: (status) => statusOf(listOf(status)),
  toScore: (hundred) => hundred / 10,
  fromScore: (score) => score * 10,
};
