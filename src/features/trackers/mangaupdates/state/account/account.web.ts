import { observable } from "@legendapp/state";
import { syncObservable } from "@legendapp/state/sync";
import { ObservablePersist } from "@/state/observable-persist";
import type { MangaUpdatesUser } from "./account";

/** The MangaUpdates sign-in; the desktop window has no keychain. */
export const mangaupdatesAccount$ = observable({
  token: undefined as string | undefined,
  user: undefined as MangaUpdatesUser | undefined,
});

syncObservable(mangaupdatesAccount$.token, {
  persist: { name: "mangaupdates-token", plugin: ObservablePersist },
});
syncObservable(mangaupdatesAccount$.user, {
  persist: { name: "mangaupdates-user", plugin: ObservablePersist },
});
