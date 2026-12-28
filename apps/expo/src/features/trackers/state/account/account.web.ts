import { observable } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import { ObservablePersist } from "@/state/observable-persist";
import { perTracker } from "../per-tracker";
import type { TrackerUser } from "./account";

/** The sign-in to a tracker; the desktop window has no keychain. */
export const accountOf = perTracker((id) => {
  const account$ = observable({
    token: undefined as string | undefined,
    user: undefined as TrackerUser | undefined,
  });
  syncObservable(account$.token, {
    persist: { name: `${id}-token`, plugin: ObservablePersist },
  });
  syncObservable(account$.user, {
    persist: { name: `${id}-user`, plugin: ObservablePersist },
  });
  return account$;
});
