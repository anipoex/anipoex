import { observe } from "@legendapp/state";
import {
  addNetworkStateListener,
  getNetworkStateAsync,
  type NetworkState,
} from "expo-network";
import { AppState, Platform } from "react-native";
import { anilist } from "@/features/trackers/definitions";
import { fetchOrNetworkError, isNetworkError } from "@/graphql/utils";
import {
  answerCount,
  network$,
  networkAnswered,
  networkFailed,
  setSystem,
} from "./network";
import { dropOutcome, failureCounts, retryCheck } from "./utils";

const POLL_MS = 30_000;
// Shorter than a request's, yet past the 4.7–6.4 s the first request took
// after Android lifted its background block.
const PING_TIMEOUT_MS = 10_000;
// A drop this short (the screen waking, Wi-Fi handing over) isn't offline,
// and a request that fails meanwhile pings, which decides sooner.
const DROP_GRACE_MS = 5_000;

/** Asks AniList for nothing: any HTTP answer proves the way is open. */
async function check() {
  const url = anilist.api;
  if (!url) return;
  const seen = answerCount();
  try {
    await fetchOrNetworkError(
      url,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"query":"{__typename}"}',
      },
      PING_TIMEOUT_MS,
    );
    networkAnswered();
  } catch (error) {
    if (
      isNetworkError(error) &&
      failureCounts(Platform.OS, AppState.currentState)
    )
      networkFailed(seen);
  }
}

let pinging: Promise<void> | undefined;

/** One check at a time: a burst of failed requests shares it. */
export function ping() {
  pinging ??= check().finally(() => {
    pinging = undefined;
  });
  return pinging;
}

let drop: ReturnType<typeof setTimeout> | undefined;
let connects = 0;

// The event may be from before Android lifted a background block: read again.
function confirmDrop() {
  drop = undefined;
  const seen = connects;
  const settle = (state: NetworkState) => {
    const outcome = dropOutcome(state.isConnected, connects !== seen);
    if (outcome === "offline") setSystem(false);
    else if (outcome === "apply") apply(state);
  };
  getNetworkStateAsync().then(settle, () => settle({ isConnected: false }));
}

// Android's "no internet" means Google's check failed, which a blocked check
// or some VPNs and private DNS also cause: AniList's answer decides instead.
function apply({ isConnected, isInternetReachable }: NetworkState) {
  if (isConnected === false) {
    drop ??= setTimeout(confirmDrop, DROP_GRACE_MS);
    return;
  }
  connects++;
  clearTimeout(drop);
  drop = undefined;
  const wasConnected = network$.system.peek();
  setSystem(true);
  if (!wasConnected || isInternetReachable === false) void ping();
}

function retry() {
  if (AppState.currentState !== "active") return;
  const check = retryCheck(network$.peek());
  if (check === "system") getNetworkStateAsync().then(apply, () => {});
  else if (check === "anilist") void ping();
}

// The static web render has no `window`, and expo-network reports offline there.
if (typeof window !== "undefined") {
  getNetworkStateAsync().then(apply, () => {});
  addNetworkStateListener(apply);
  setInterval(retry, POLL_MS);
  AppState.addEventListener("change", (state) => {
    if (state === "active") retry();
  });
  if (__DEV__)
    observe(() =>
      console.log(
        `[network] system ${network$.system.get()}, reachable ${network$.reachable.get()}`,
      ),
    );
}
