import { AppState } from "react-native";
import { toast } from "@/components/ui/toast";
import { addSyncJob } from "@/features/sync/state/engine";
import { github$ } from "@/features/sync/state/github";
import { network$ } from "@/state/network";
import { settings$ } from "@/state/settings";
import { finishOffScreen } from "@/utils/background-time";
import {
  localCatalog$,
  NEWER_FORMAT,
  onLocalEdit,
  syncCatalog,
} from "./local-catalog";

/** A burst of saves (a few chapters read in a row) goes out as one write. */
const DEBOUNCE_MS = 5000;

/** Once a session: every sync finds the same file. */
let warnedNewer = false;

async function sendCatalog() {
  const token = github$.token.peek();
  const gistId = settings$.localCatalog.gistId.peek();
  if (!token || !gistId || !network$.online.peek()) return;
  await syncCatalog({ token, gistId });
  if (warnedNewer || localCatalog$.newer.peek().length === 0) return;
  warnedNewer = true;
  toast.warning(NEWER_FORMAT);
}

// Rides on every sync: opening the app, the interval, Sync now, leaving it.
addSyncJob("local-catalog", sendCatalog);

let debounce: ReturnType<typeof setTimeout> | undefined;
// Each edit restarts the wait: one made while a push runs needs a send too.
onLocalEdit(() => {
  clearTimeout(debounce);
  // Made as the app leaves (the reader closing): no timer runs off screen.
  if (AppState.currentState === "background") {
    debounce = undefined;
    void finishOffScreen("Local catalog", sendCatalog);
    return;
  }
  debounce = setTimeout(() => {
    debounce = undefined;
    void sendCatalog();
  }, DEBOUNCE_MS);
});

// Off screen a timer never fires: a waiting send goes as the app leaves.
AppState.addEventListener("change", (state) => {
  if (state !== "background" || debounce === undefined) return;
  clearTimeout(debounce);
  debounce = undefined;
  void finishOffScreen("Local catalog", sendCatalog);
});
