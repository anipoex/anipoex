import {
  Box,
  Column,
  getMaterialColors,
  Image,
  LinearProgressIndicator,
  Row,
  Text,
  TextButton,
} from "@expo/ui/jetpack-compose";
import {
  background,
  cornerRadius,
  fillMaxWidth,
  height,
  padding,
  size,
} from "@expo/ui/jetpack-compose/modifiers";
import {
  addUserInteractionListener,
  type CustomNotificationOptions,
  createCustomNotification,
} from "expo-widgets";
import { TRACK_HEIGHT } from "@/components/ui/progress/constants";
import { backgroundWork } from "@/utils/background-time";
import {
  notificationUpdates,
  postNotification,
  type Shown,
} from "@/utils/post-notification";
import { imageLoader, type WidgetUpdates } from "@/utils/widget-updates";
import { scanStops } from "../../state/scan-views";
import { type LibraryActivity, libraryStatus } from "../library-run";
import { mangaKey, mangaLink } from "../manga-key";
import type {
  LibraryActivityArgs,
  ScanActivity,
  ScanActivityArgs,
} from "./scan-activity";
import { announceScan } from "./utils/announce";
import { marksById, type SourceMark, setMark } from "./utils/marks";
import {
  counted,
  groupStatus,
  isRunning,
  joinGroup,
  type Scan,
  scanStatus,
  trackScan,
} from "./utils/status";
import {
  endCovers,
  routeStop,
  stopTarget,
  type WidgetCover,
  type WidgetMark,
  widgetMarks,
} from "./utils/widget-props";

interface Props {
  name: string;
  status: string;
  /** 0 to 1; null loops, for a rescan. */
  progress: number | null;
  /** Set once the scan ends. */
  ended: boolean;
  /** The house Progress's track; the shade takes it only as a plain bar. */
  trackHeight: number;
  /** The cover's widget file. */
  cover?: string;
  marks: WidgetMark[];
  more: number;
  /** The Reading scan's place in the list. */
  library?: string;
  /** The Reading scan's manga still finishing behind this one. */
  finishing?: string;
  /** An ended Reading scan's manga with new chapters, up to 3. */
  covers: WidgetCover[];
  /** The ended Reading scan's other manga with new chapters. */
  coversMore?: number;
  /** The Stop button's target; none once the scan ends. */
  stop?: string;
}

// A widget function runs in its own runtime: all it shows comes in props.
const ScanNotification = createCustomNotification<Props>(
  "ScanNotification",
  (props) => {
    "widget";
    // The device's palette in the shade's scheme: the shade follows the
    // device's theme, not the app's.
    const m3 = getMaterialColors();
    const cover = (uri: string | undefined, width: number, tall: number) =>
      uri && (
        <Image
          source={{ uri }}
          contentScale="crop"
          modifiers={[size(width, tall), cornerRadius(width / 6)]}
        />
      );
    const covers = (width: number, tall: number) =>
      props.covers.length > 0 ? (
        <Row verticalAlignment="center">
          {props.covers.map((c, i) => (
            <Column
              key={String(i)}
              horizontalAlignment="center"
              modifiers={[padding(0, 0, 4, 0)]}
            >
              {cover(c.uri, width, tall)}
              <Text
                color={m3.primary}
                style={{ fontSize: 9, fontWeight: "bold" }}
              >{`+${c.unread}`}</Text>
            </Column>
          ))}
          {!!props.coversMore && (
            <Text
              color={m3.onSurfaceVariant}
              style={{ typography: "labelSmall" }}
            >{`+${props.coversMore}`}</Text>
          )}
        </Row>
      ) : (
        cover(props.cover, width, tall)
      );
    const mark = (m: WidgetMark, i: number) => {
      const dim = m.state === "pending" || m.state === "nomatch";
      return (
        <Column
          key={String(i)}
          horizontalAlignment="center"
          modifiers={[padding(0, 0, 4, 0)]}
        >
          {m.uri ? (
            <Image
              source={{ uri: m.uri }}
              alpha={dim ? 0.4 : 1}
              modifiers={[size(18, 18), cornerRadius(5)]}
            />
          ) : (
            <Box
              contentAlignment="center"
              modifiers={[
                size(18, 18),
                cornerRadius(5),
                background(m3.surfaceContainerHighest),
              ]}
            >
              {/* A Box has no alpha: its initials dim instead. */}
              <Text
                color={dim ? m3.outline : m3.onSurfaceVariant}
                style={{ fontSize: 8, fontWeight: "bold" }}
              >
                {m.initials}
              </Text>
            </Box>
          )}
          {m.state === "found" && !!m.unread && (
            <Text
              color={m3.primary}
              style={{ fontSize: 9, fontWeight: "bold" }}
            >{`+${m.unread}`}</Text>
          )}
        </Column>
      );
    };
    const progress = (
      <LinearProgressIndicator
        progress={props.progress ?? undefined}
        color={m3.primary}
        trackColor={m3.surfaceContainerHighest}
        modifiers={[
          fillMaxWidth(),
          height(props.trackHeight),
          cornerRadius(props.trackHeight / 2),
        ]}
      />
    );
    const name = (
      <Text
        color={m3.onSurface}
        maxLines={1}
        style={{ typography: "titleSmall" }}
      >
        {props.name}
      </Text>
    );
    const status = (
      <Text color={m3.onSurfaceVariant} style={{ typography: "bodySmall" }}>
        {props.status}
      </Text>
    );

    return {
      collapsed: (
        <Row verticalAlignment="center">
          {covers(28, 40)}
          <Column modifiers={[fillMaxWidth(), padding(8, 0, 0, 0)]}>
            {name}
            {/* A rescan has no count on its bar, so it names its source. */}
            {(props.ended || props.progress === null) && status}
            {!props.ended && progress}
          </Column>
        </Row>
      ),
      expanded: (
        <Column>
          <Row verticalAlignment="center">
            {covers(40, 56)}
            <Column modifiers={[fillMaxWidth(), padding(8, 0, 0, 0)]}>
              {props.library && (
                <Text
                  color={m3.onSurfaceVariant}
                  style={{ typography: "labelSmall" }}
                >
                  {props.library}
                </Text>
              )}
              {name}
              {props.marks.length > 0 && (
                <Row modifiers={[padding(0, 4, 0, 4)]}>
                  {props.marks.map(mark)}
                  {props.more > 0 && (
                    <Text
                      color={m3.onSurfaceVariant}
                      style={{ typography: "labelSmall" }}
                    >{`+${props.more}`}</Text>
                  )}
                </Row>
              )}
              {!props.ended && progress}
              {status}
              {props.finishing && (
                <Text
                  color={m3.onSurfaceVariant}
                  style={{ typography: "labelSmall" }}
                >
                  {props.finishing}
                </Text>
              )}
            </Column>
          </Row>
          {props.stop && (
            // Under the text, past the 40dp cover and its 8dp gap.
            <Row modifiers={[padding(48, 4, 0, 0)]}>
              {/* The Compose Button's types lack the widget-only `target`. */}
              <TextButton
                {...{ target: props.stop }}
                colors={{ contentColor: m3.primary }}
              >
                <Text color={m3.primary}>Stop</Text>
              </TextButton>
            </Row>
          )}
        </Column>
      ),
    };
  },
);

// Left behind by a run that was killed mid-scan.
void ScanNotification.cancelAll().catch(() => {});

addUserInteractionListener(({ target }) => routeStop(target));

// Denied or dismissed, the sheet still shows the scan.
const post = (props: Props, options: CustomNotificationOptions) =>
  postNotification(ScanNotification, props, options);

const updates = notificationUpdates<Props>;

/** Scans running, which keep the app alive off screen. */
let active = 0;
// A scan has no suspend: when Android takes the time back it runs on until frozen.
const work = backgroundWork("Scan sources", {
  running: () => active > 0,
  expire: () => {},
  back: () => {},
});
/** Holds the app awake until the returned end runs, once. */
const keepAwake = () => {
  active++;
  work.hold();
  let ended = false;
  return () => {
    if (ended) return;
    ended = true;
    if (--active === 0) work.release();
  };
};

interface Group {
  key: string;
  name: string;
  cover?: string;
  scans: Scan[];
  marks: Record<string, SourceMark>;
  image: (url: string | undefined) => string | undefined;
  shown?: Shown<Props>;
  updates?: WidgetUpdates<Props>;
  /** A Scan all's, kept for the group's last end: a rescan may end later. */
  notifyNew?: ScanActivityArgs["notifyNew"];
}

const groups = new Map<number, Group>();

const propsOf = (group: Group): Props => {
  const { key, name, scans, image } = group;
  const all = counted(scans);
  const running = isRunning(scans);
  return {
    name,
    status: groupStatus(scans),
    progress: all ? all.done / all.total : null,
    ended: !running,
    trackHeight: TRACK_HEIGHT.md,
    cover: image(group.cover),
    ...widgetMarks(Object.values(group.marks), image),
    covers: [],
    stop: running && scanStops.has(key) ? stopTarget(key) : undefined,
  };
};

const render = (group: Group) => {
  const next = propsOf(group);
  if (next.ended) void group.updates?.end(next);
  else group.updates?.push(next);
};

/**
 * An ongoing notification of the manga's scans, one for all that run
 * together; a tap opens the manga.
 */
export function startScanActivity({
  mangaId,
  name,
  total,
  source,
  cover,
  sources,
  onStop,
  announce,
  notifyNew,
}: ScanActivityArgs): ScanActivity {
  const scan: Scan = { done: 0, total, found: null, source: source?.name };
  const { group, running } = joinGroup(groups, mangaId, scan, () => {
    const next: Group = {
      key: String(mangaId),
      name,
      cover,
      scans: [],
      marks: {},
      image: () => undefined,
    };
    next.image = imageLoader(() => render(next));
    return next;
  });
  Object.assign(group.marks, marksById(sources));
  group.notifyNew ??= notifyNew;
  if (onStop) scanStops.set(group.key, onStop);
  if (announce && !running) announceScan(`Scanning ${name}`);
  if (running) render(group);
  else {
    group.shown = post(propsOf(group), {
      id: `scan-${mangaId}`,
      ongoing: true,
      url: mangaLink(mangaKey("anilist", mangaId)),
    });
    group.updates = updates(group.shown);
  }

  const tracked = trackScan(scan, () => render(group));
  const awake = keepAwake();

  return {
    progress: tracked.progress,
    mark: (id, mark) => {
      setMark(group.marks, id, mark);
      render(group);
    },
    end: (found) => {
      tracked.end(found);
      if (isRunning(group.scans)) return awake();
      scanStops.delete(group.key);
      const { shown, notifyNew: prepare } = group;
      group.notifyNew = undefined;
      // Awake until what it found is posted; the end goes out first.
      void Promise.all([
        group.updates?.end(propsOf(group)),
        prepare?.().catch(() => undefined),
      ])
        .then(([, posts]) => {
          if (!posts) return;
          // A scan started since then reposted under the same id.
          if (groups.get(mangaId)?.shown === shown)
            void shown?.then((n) => n?.cancel());
          return posts();
        })
        .finally(awake);
    },
  };
}

// Runs share one notification id: a run's late end must not land on the next.
let libraryRun = 0;

/**
 * The Reading scan in one notification, showing each manga as it comes; its
 * scans post none of their own. A tap opens Activity.
 */
export function startLibraryActivity({
  total,
  onStop,
  notifyNew,
}: LibraryActivityArgs): LibraryActivity {
  const run = ++libraryRun;
  scanStops.set("library", onStop);
  announceScan(`Scanning ${total} manga`);
  const awake = keepAwake();
  let view: {
    name: string;
    cover?: string;
    marks: Record<string, SourceMark>;
    scan?: Scan;
    index: number;
    total: number;
    newSoFar: number;
  } = { name: "Reading", marks: {}, index: 1, total, newSoFar: 0 };
  let finishing: string | undefined;
  let ended = false;
  const propsOfView = (): Props => {
    const { scan, index, total } = view;
    const done = index - 1 + (scan ? scan.done / scan.total : 0);
    return {
      name: view.name,
      status: scan ? scanStatus(scan) : "Checking sources",
      progress: total ? done / total : 0,
      ended: false,
      trackHeight: TRACK_HEIGHT.md,
      cover: image(view.cover),
      ...widgetMarks(Object.values(view.marks), image),
      library: `Reading · ${index} of ${total} · ${view.newSoFar} with new chapters`,
      finishing,
      covers: [],
      stop: stopTarget("library"),
    };
  };
  const render = () => {
    if (!ended) notification.push(propsOfView());
  };
  const image = imageLoader(render);
  const shown = post(propsOfView(), {
    id: "scan-library",
    ongoing: true,
    url: "anipoex://activity?filter=scans",
  });
  const notification = updates(shown);

  return {
    finishing: (line) => {
      finishing = line;
      render();
    },
    manga: ({ entry, index, total, newSoFar }) => {
      // Shown before its scan starts: a manga read recently never starts one.
      view = {
        name: entry.name,
        cover: entry.cover,
        marks: {},
        index,
        total,
        newSoFar,
      };
      render();
      return ({ name, total: sources, cover, ...args }) => {
        const scan: Scan = { done: 0, total: sources, found: null };
        const marks = marksById(args.sources);
        view = { ...view, name, cover, marks, scan };
        render();
        return {
          ...trackScan(scan, render),
          mark: (id, mark) => {
            setMark(marks, id, mark);
            render();
          },
        };
      };
    },
    end: (summary) => {
      ended = true;
      scanStops.delete("library");
      // Held until the end is sent: a notification per manga replaces it, or
      // its covers download first.
      void (notifyNew?.().catch(() => undefined) ?? Promise.resolve(undefined))
        .then(async (posts) => {
          if (run !== libraryRun) return posts?.();
          if (posts) {
            // Gone as the posts go out, not after the last.
            const gone = notification
              .end({ ...propsOfView(), ended: true })
              .then(() => {
                if (run === libraryRun) return shown.then((n) => n?.cancel());
              });
            await Promise.all([gone, posts()]);
            return;
          }
          const covers = await endCovers(summary.withNew);
          if (run !== libraryRun) return;
          return notification.end({
            name: "Reading",
            status: libraryStatus(summary),
            progress: 1,
            ended: true,
            trackHeight: TRACK_HEIGHT.md,
            marks: [],
            more: 0,
            ...covers,
          });
        })
        .finally(awake);
    },
  };
}
