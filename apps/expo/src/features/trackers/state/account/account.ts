import { observable } from "@legendapp/state";
import { synced, syncObservable } from "@legendapp/state/sync";
import * as SecureStore from "expo-secure-store";
import { ObservablePersist } from "@/state/observable-persist";
import { perTracker } from "../per-tracker";

export interface TrackerUser {
  name: string;
}

/**
 * The sign-in to a tracker, on this device only. A `user` with no `token` was
 * signed out by the site and has to sign in again.
 */
export const accountOf = perTracker((id) => {
  const key = `${id}_session_token`;
  const account$ = observable({
    token: synced({
      get: () => SecureStore.getItem(key) || undefined,
      set: ({ value }) =>
        value
          ? SecureStore.setItemAsync(key, value)
          : SecureStore.deleteItemAsync(key),
    }),
    user: undefined as TrackerUser | undefined,
  });
  syncObservable(account$.user, {
    persist: { name: `${id}-user`, plugin: ObservablePersist },
  });
  return account$;
});
