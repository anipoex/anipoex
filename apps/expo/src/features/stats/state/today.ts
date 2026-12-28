import { observable } from "@legendapp/state";
import { addDays } from "../utils/reading-stats";

/** Local midnight of today (ms); it moves on when the day does. */
export const today$ = observable(addDays(new Date(), 0).getTime());

function nextDay() {
  setTimeout(() => {
    today$.set(addDays(new Date(), 0).getTime());
    nextDay();
  }, addDays(new Date(), 1).getTime() - Date.now());
}
nextDay();
