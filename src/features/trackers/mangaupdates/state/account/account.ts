import { observable } from "@legendapp/state";
import { synced, syncObservable } from "@legendapp/state/sync";
import * as SecureStore from "expo-secure-store";
import { ObservablePersist } from "@/state/observable-persist";

const TOKEN_KEY = "mangaupdates_session_token";

export interface MangaUpdatesUser {
  name: string;
}

/**
 * The MangaUpdates sign-in, on this device only. A `user` with no `token` was
 * signed out by the site and has to sign in again.
 */
export const mangaupdatesAccount$ = observable({
  token: synced({
    get: () => SecureStore.getItem(TOKEN_KEY) || undefined,
    set: ({ value }) =>
      value
        ? SecureStore.setItemAsync(TOKEN_KEY, value)
        : SecureStore.deleteItemAsync(TOKEN_KEY),
  }),
  user: undefined as MangaUpdatesUser | undefined,
});

syncObservable(mangaupdatesAccount$.user, {
  persist: { name: "mangaupdates-user", plugin: ObservablePersist },
});
