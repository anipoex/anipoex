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
import { findSequelNotices, markNoticed } from "../state/next-seasons";
import { type MangaKey, mangaKey, mangaLink } from "./manga-key";
import {
  chapterLabel,
  type NewChapters,
  newestFirst,
  postOrder,
  summaryBody,
} from "./new-chapters";

const GROUP = "new-chapters";

// An AniList id and its key give the same id.
const chaptersNotificationId = (id: number | MangaKey) => `chapters-${id}`;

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
          url: "anipoex://activity?filter=scans",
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
 * A manga's chapters past its total, when it has a known sequel, are the
 * sequel's: only what falls within the total is still its own news.
 */
function ownNews(list: NewChapters[], ends: Map<MangaKey, number>) {
  return list.flatMap((m) => {
    const end = ends.get(m.key);
    if (end === undefined) return [m];
    return m.from > end ? [] : [{ ...m, to: Math.min(m.to, end) }];
  });
}

/**
 * One per manga, only the newest upload making a sound; resolves to nothing
 * when none will show. `offScreen`: only while the app is in the background.
 * A `scanned` manga whose sources run into its sequel posts the sequel's in
 * place of the chapters past its total.
 */
export async function prepareNewChapterPosts(
  found: NewChapters[],
  { offScreen = false, scanned = [] as { key: MangaKey; name: string }[] } = {},
): Promise<NewChapterPosts | undefined> {
  if (!turnedOn() || (offScreen && appOnScreen())) return;
  // A detail is asked for only on screen: off screen it waits to be opened.
  const { notices: sequels, ends } = await findSequelNotices(scanned, {
    ask: !offScreen && appOnScreen(),
  });
  const list = ownNews(found, ends);
  if (!(list.length || sequels.length)) return;
  // Asked again here: it may have changed in system settings since the start.
  if (!(await checkNotifications())) return;
  return async () => {
    const shown = postOrder(list);
    const images = await Promise.all(
      [...shown, ...sequels].map((m) => widgetImage(m.cover)),
    );
    const now = Date.now();
    const posts = [
      ...shown.map(
        (m, i): LocalNotification => ({
          id: chaptersNotificationId(m.key),
          title: m.name,
          body: chapterLabel(m.from, m.to),
          image: images[i],
          url: mangaLink(m.key),
          group: GROUP,
          sortKey: newestFirst(m.uploadedAt),
          silent: true,
        }),
      ),
      ...sequels.map(
        (s, i): LocalNotification => ({
          id: chaptersNotificationId(s.sequelId),
          title: s.title,
          body: s.body,
          image: images[shown.length + i],
          url: mangaLink(mangaKey("anilist", s.sequelId)),
          group: GROUP,
          sortKey: newestFirst(now),
          silent: true,
        }),
      ),
    ];
    // Only the newest makes a sound.
    posts[posts.length - 1].silent = false;
    for (const s of sequels) markNoticed(s.sequelId);
    // Before its children: with the shade open, Android broke the group otherwise.
    await postSummary(posts);
    await Promise.all(posts.map(notify));
  };
}
