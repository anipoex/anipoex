import { addSyncJob } from "@/features/sync/state/engine";
import { github$ } from "@/features/sync/state/github";
import { network$ } from "@/state/network";
import { settings$ } from "@/state/settings";
import { syncCatalog } from "./local-catalog";

// Rides on every sync: opening the app, the interval, Sync now, leaving it.
addSyncJob("local-catalog", async () => {
  const token = github$.token.peek();
  const gistId = settings$.localCatalog.gistId.peek();
  if (!token || !gistId || !network$.online.peek()) return;
  await syncCatalog({ token, gistId });
});
