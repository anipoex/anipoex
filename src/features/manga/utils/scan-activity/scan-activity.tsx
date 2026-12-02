import { observe } from "@legendapp/state";
import { type ProgressToast, toast } from "@/components/ui/toast";
import { desktop } from "@/utils/desktop";
import { ScanCard } from "../../components/scan-card";
import { scanStops, scanViews$, shownPath$ } from "../../state/scan-views";
import { type LibraryActivity, libraryStatus } from "../library-run";
import type { NewChapterPosts } from "../new-chapter-notifications";
import { sourceListMangaId } from "../source-list-href";
import { marksById, orderMarks, type SourceMark, setMark } from "./utils/marks";
import {
  counted,
  groupStatus,
  isRunning,
  joinGroup,
  type Scan,
  scanStatus,
  trackScan,
} from "./utils/status";

export interface ScanActivityArgs {
  mangaId: number;
  name: string;
  total: number;
  /** A rescan of this one source: nothing to count, so its progress loops. */
  source?: { id: string; name: string };
  cover?: string;
  /** The sources the scan probes, all pending. */
  sources: SourceMark[];
  onStop?: () => void;
  /**
   * Started where nothing else shows it (a card's menu): a toast says so.
   * @platform ios
   * @platform android
   */
  announce?: boolean;
  /**
   * What posts the news of the manga's scans, called as the last one ends;
   * when something will post, the scans' own notification goes.
   * @platform ios
   * @platform android
   */
  notifyNew?: () => Promise<NewChapterPosts | undefined>;
}

/** The scan outside the sheet: in the OS where it can, else in the app. */
export interface ScanActivity {
  progress(done: number): void;
  mark(id: string, mark: Pick<SourceMark, "state" | "unread">): void;
  /** `found`: the sources that have the manga. */
  end(found: number): void;
}

export interface LibraryActivityArgs {
  total: number;
  onStop: () => void;
  /**
   * What posts the manga with new chapters; when something will post, it
   * replaces the run's end summary.
   * @platform ios
   * @platform android
   */
  notifyNew?: () => Promise<NewChapterPosts | undefined>;
}

const canNotify = () => typeof Notification !== "undefined";

/**
 * Asks for notifications once; call it on the scan's starting click, since
 * browsers drop a prompt without one.
 * @platform web
 */
export function askToNotify() {
  if (canNotify() && Notification.permission === "default")
    void Notification.requestPermission();
}

const notify = (title: string, body: string) => {
  if (Notification.permission !== "granted") return;
  const notification = new Notification(title, { body });
  notification.onclick = () => window.focus();
};

const groups = new Map<
  number,
  { scans: Scan[]; marks: Record<string, SourceMark>; live?: ScanToast }
>();

const ACTIVITY = "/settings/activity";

type ScanToast = ReturnType<typeof scanToast>;

/**
 * A progress toast showing `scanViews$[key]`, with its Stop, and none while
 * `covered` says the route on screen already shows the scan. `end` closes it
 * and says whether it was showing.
 */
function scanToast(
  label: string,
  key: string,
  covered: (path: string) => boolean,
) {
  let live: ProgressToast | undefined;
  const stop = observe(() => {
    if (!covered(shownPath$.get())) {
      live ??= toast.progress(label, {
        bar: false,
        detail: <ScanCard viewKey={key} />,
        action: { label: "Stop", onAction: () => scanStops.get(key)?.() },
      });
      return;
    }
    live?.dismiss();
    live = undefined;
  });
  return {
    end: () => {
      stop();
      live?.dismiss();
      return live !== undefined;
    },
  };
}

/**
 * A progress toast per manga for all its scans that run together, once one is
 * a Scan all; desktop also shows a Scan all on the Dock icon, and the result
 * of one as a notification when the app is out of sight.
 */
export function startScanActivity({
  mangaId,
  name,
  total,
  source,
  cover,
  sources,
  onStop,
}: ScanActivityArgs): ScanActivity {
  const scan: Scan = { done: 0, total, found: null, source: source?.name };
  const { group } = joinGroup(groups, mangaId, scan, () => ({
    scans: [],
    marks: {},
  }));
  Object.assign(group.marks, marksById(sources));
  if (onStop) scanStops.set(String(mangaId), onStop);
  const view$ = scanViews$[mangaId];
  const show = () => {
    const { scans } = group;
    const all = counted(scans);
    // Only a Scan all owns the Dock bar: another manga's may be on it.
    if (scans.some((s) => !s.source))
      desktop?.scanProgress(all ? all.done / all.total : -1);
    if (isRunning(scans)) {
      view$.set({
        mangaId,
        name,
        status: groupStatus(scans),
        progress: all ? all.done / all.total : null,
        cover,
        marks: orderMarks(Object.values(group.marks)),
      });
      // A rescan is short and its sheet shows it: only a Scan all gets one.
      if (!group.live && scans.some((s) => !s.source))
        group.live = scanToast(
          "Scanning sources",
          String(mangaId),
          (path) => path === ACTIVITY || sourceListMangaId(path) === mangaId,
        );
      return;
    }
    view$.delete();
    scanStops.delete(String(mangaId));
    const { live } = group;
    group.live = undefined;
    if (!live) return;
    const shown = live.end();
    const body = groupStatus(scans);
    if (!document.hasFocus() && canNotify()) notify(`Scanned ${name}`, body);
    // Covered, the screen on top already shows how it ended.
    else if (shown) toast.success(`${name}: ${body}`);
  };
  if (!source) askToNotify();
  show();

  return {
    ...trackScan(scan, show),
    mark: (id, mark) => {
      setMark(group.marks, id, mark);
      show();
    },
  };
}

/**
 * The Reading scan in one toast showing the view at `library`, replaced for
 * each manga; the list's summary toast is the caller's, so only a
 * notification ends it here.
 */
export function startLibraryActivity({
  total,
  onStop,
}: LibraryActivityArgs): LibraryActivity {
  const view$ = scanViews$.library;
  scanStops.set("library", onStop);
  const live = scanToast(
    `Scanning ${total} manga`,
    "library",
    (path) => path === ACTIVITY,
  );
  let finishing: string | undefined;
  return {
    finishing: (line) => {
      finishing = line;
      if (view$.peek()) view$.library.finishing.set(line);
    },
    manga: ({ entry, index, total, newSoFar }) => {
      const library = { index, total, newSoFar };
      desktop?.scanProgress((index - 1) / total);
      // Shown before its scan starts: a manga read recently never starts one.
      view$.set({
        mangaId: entry.mangaId,
        name: entry.name,
        status: "Checking sources",
        progress: null,
        cover: entry.cover,
        marks: [],
        library: { ...library, finishing },
      });
      return ({ mangaId, name, total: sources, cover, ...args }) => {
        const scan: Scan = { done: 0, total: sources, found: null };
        const marks = marksById(args.sources);
        const show = () =>
          view$.set({
            mangaId,
            name,
            status: scanStatus(scan),
            progress: scan.done / scan.total,
            cover,
            marks: orderMarks(Object.values(marks)),
            library: { ...library, finishing },
          });
        show();
        return {
          ...trackScan(scan, show),
          mark: (id, mark) => {
            setMark(marks, id, mark);
            show();
          },
        };
      };
    },
    end: (summary) => {
      live.end();
      view$.delete();
      scanStops.delete("library");
      desktop?.scanProgress(-1);
      if (!document.hasFocus() && canNotify())
        notify("Scanned Reading", libraryStatus(summary));
    },
  };
}
