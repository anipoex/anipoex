import { observable, observe } from "@legendapp/state";

export const network$ = observable({
  system: true,
  reachable: true,
  online: (): boolean => network$.system.get() && network$.reachable.get(),
});

// One set for every copy of this module: Fast Refresh keeps the old copy's
// observer running beside the new one.
const shared = globalThis as {
  __networkState?: { listeners: Set<() => void>; announced: boolean };
};
shared.__networkState ??= { listeners: new Set(), announced: false };
const state = shared.__networkState;

let wasOnline = true;
observe(() => {
  const online = network$.online.get();
  const returned = online && !wasOnline;
  wasOnline = online;
  if (!returned) return;
  // A throw here would break Legend's batching for every observable after it.
  for (const listener of state.listeners) {
    try {
      listener();
    } catch (error) {
      console.error("[network] a reconnect listener failed", error);
    }
  }
});

export function setSystem(connected: boolean) {
  network$.system.set(connected);
  if (!connected) network$.reachable.set(false);
}

let answers = 0;
export const answerCount = () => answers;

/** A check begun after `seen` answers failed; an answer since then wins. */
export function networkFailed(seen = answers) {
  if (answers > seen) return;
  network$.reachable.set(false);
}

export function networkAnswered() {
  answers++;
  network$.reachable.set(true);
}

export function onReconnect(listener: () => void) {
  state.listeners.add(listener);
  return () => {
    state.listeners.delete(listener);
  };
}

export function markOfflineAnnounced() {
  state.announced = true;
}

export function takeAnnounced() {
  const announced = state.announced;
  state.announced = false;
  return announced;
}
