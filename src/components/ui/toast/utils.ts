import { observable } from "@legendapp/state";

/**
 * Room a bar floating at the screen's foot takes, in dp: toasts rise above it.
 * @platform android
 */
export const toastInset$ = observable(0);
