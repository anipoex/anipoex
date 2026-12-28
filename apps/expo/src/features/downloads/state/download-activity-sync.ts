import { observe } from "@legendapp/state";
import {
  activityView,
  startTally,
  type Tally,
  tallyQueue,
} from "../utils/activity-view";
import {
  type DownloadActivity,
  startDownloadActivity,
} from "../utils/download-activity";
import {
  downloaded$,
  downloadProgress$,
  downloadQueue$,
  downloadsOffline$,
  downloadsPaused$,
  downloadsSuspended$,
} from "./download-queue";
import { pauseDownloads } from "./run-downloads";

/** A key is `mangaKey/sourceId/hash`; `downloaded$` is `mangaKey/sourceId` → hash. */
const isDownloaded = (key: string) => {
  const at = key.lastIndexOf("/");
  return !!downloaded$.peek()[key.slice(0, at)]?.[key.slice(at + 1)];
};

/** A pause ends the activity outside the app but keeps its count for the resume. */
export function syncDownloadActivity() {
  let activity: DownloadActivity | undefined;
  let tally: Tally | undefined;
  return observe(() => {
    const queue = downloadQueue$.get();
    const progress = downloadProgress$.get();
    const paused =
      downloadsPaused$.get() ||
      downloadsSuspended$.get() ||
      downloadsOffline$.get();
    tally = tally ? tallyQueue(tally, queue, isDownloaded) : startTally(queue);
    const view = activityView(tally, queue, progress);
    if (view && !paused) {
      activity ??= startDownloadActivity(pauseDownloads);
      activity.update(view);
      return;
    }
    // Only paused chapters left: it ends as paused, and a resume counts on.
    const held =
      !!view || Object.values(queue).some((e) => e.state === "paused");
    activity?.end({
      done: tally.done,
      failed: tally.failed.length,
      paused: held,
    });
    activity = undefined;
    if (!held) tally = undefined;
  });
}
