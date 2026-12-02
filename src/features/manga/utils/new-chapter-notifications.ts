import { settings$ } from "@/state/settings";
import {
  appOnScreen,
  cancelNotification,
  checkNotifications,
  type LocalNotification,
  notify,
  notifySummary,
  requestNotifications,
  shownNotifications,
} from "@/utils/local-notifications";
import { widgetImage } from "@/utils/widget-image";
import {
  chapterLabel,
  type NewChapters,
  newestFirst,
  postOrder,
  summaryBody,
} from "./new-chapters";

const GROUP = "new-chapters";

const chaptersNotificationId = (mangaId: number) => `chapters-${mangaId}`;

const turnedOn = () =>
  settings$.device.newChapterNotifications.peek() !== false;

/** Asks for permission as a scan starts, so the answer is in by its end. */
export function askToNotifyNewChapters() {
  if (turnedOn()) void requestNotifications();
}

/**
 * Rewrites the group's summary over what shows, `coming` included, or clears
 * it: its count and names follow the group.
 */
const postSummary = (coming: LocalNotification[]) =>
  notifySummary(GROUP, (shown) => {
    const ids = new Set(coming.map((n) => n.id));
    const all = [...coming, ...shown.filter((n) => !ids.has(n.id))].sort(
      (a, b) => a.sortKey.localeCompare(b.sortKey),
    );
    return all.length
      ? {
          group: GROUP,
          title: `${all.length} manga with new chapters`,
          body: summaryBody(all.map((n) => n.title)),
          url: "anipoex://settings/activity?filter=scans",
        }
      : undefined;
  });

/** Clears a manga's notification, as its detail opens. */
export function clearNewChapters(mangaId: number) {
  const id = chaptersNotificationId(mangaId);
  const showing = shownNotifications(GROUP).some((n) => n.id === id);
  cancelNotification(id);
  if (showing) void postSummary([]);
}

/** Posts what a scan found; resolves once every notification is out. */
export type NewChapterPosts = () => Promise<void>;

/**
 * One notification per manga, the newest upload on top and only that one
 * making a sound. Resolves at once to what posts them, or to nothing when
 * none will show; `offScreen` posts only while the app is in the background.
 */
export async function prepareNewChapterPosts(
  list: NewChapters[],
  { offScreen = false } = {},
): Promise<NewChapterPosts | undefined> {
  if (!list.length || !turnedOn() || (offScreen && appOnScreen())) return;
  // Asked again here: it may have changed in system settings since the start.
  if (!(await checkNotifications())) return;
  return async () => {
    const shown = postOrder(list);
    const images = await Promise.all(shown.map((m) => widgetImage(m.cover)));
    const last = shown.length - 1;
    const posts = shown.map(
      (m, i): LocalNotification => ({
        id: chaptersNotificationId(m.mangaId),
        title: m.name,
        body: chapterLabel(m.from, m.to),
        image: images[i],
        url: `anipoex://manga/${m.mangaId}`,
        group: GROUP,
        sortKey: newestFirst(m.uploadedAt),
        silent: i < last,
      }),
    );
    // Before its children: with the shade open, Android broke the group otherwise.
    await postSummary(posts);
    await Promise.all(posts.map(notify));
  };
}
