import type { Observable } from "@legendapp/state";
import type { DnsId } from "@/features/extensions/runtime/runtime";
import { type Repo, storedRepo } from "@/features/extensions/utils/repo";
import {
  type HomeLayout,
  normalizeLayout,
} from "@/features/home/utils/home-layout";
import type { TitlePosition } from "@/features/manga/components/manga-card";
import {
  type ListOptions,
  normalizeListOptions,
} from "@/features/manga/utils/list-options";
import {
  DEFAULT_DENSITY,
  type Density,
} from "@/features/manga/utils/list-view";
import {
  isThreadSort,
  type ThreadSortKey,
} from "@/features/manga/utils/threads";
import {
  THEME_FAMILIES,
  type ThemeFamilyId,
  type ThemePreference,
} from "@/state/theme/constants";

export interface Settings {
  /** 0 until the legacy tables were migrated. */
  version: number;
  theme: { family: ThemeFamilyId; preference: ThemePreference };
  home: HomeLayout;
  mangaList: {
    density: Density;
    title: TitlePosition;
    /** Fetch the whole list on open or return, when older than `minutes`. */
    refresh: { onOpen: boolean; minutes: number };
  };
  extensions: { repos: Repo[] };
  sources: {
    autoPick: boolean;
    languages: string[];
    /** Seconds a source's read may take in a Reading scan; 0 never skips. */
    slowSkip: number;
  };
  localCatalog: {
    /** The catalog gist; undefined looks for one, null was turned off. */
    gistId?: string | null;
  };
  /** This device's own values, never synced. */
  device: {
    dns?: DnsId;
    /** Names this device's sync files. */
    id?: string;
    /** The folder this device syncs through: a path, or a SAF URI on Android. */
    folder?: string;
    /** Minutes between syncs while the app is open; 0 never polls. */
    syncInterval?: number;
    /** When the whole manga list was last fetched, in epoch ms. */
    listRefreshedAt?: number;
    /** Where chapter downloads go; "sync" follows `folder`. */
    downloadsIn?: "sync" | "folder" | "device";
    /** Same format as `folder`; used when `downloadsIn` is "folder". */
    downloadsFolder?: string;
    /**
     * The manga list's filters and sort, kept per device: unread and
     * downloads differ by device.
     */
    mangaList?: ListOptions;
    /** Look for an app update once a day; on unless turned off. */
    updateCheck?: boolean;
    /** When the app last looked for an update, in epoch ms. */
    updateCheckedAt?: number;
    /** A notification per manga a scan finds new chapters for; on unless turned off. */
    newChapterNotifications?: boolean;
    /**
     * "Your reading" went into an untouched Balanced or Personal once, so
     * turning it off, or a layout synced from an older build, stays as is.
     */
    homeReadingAdded?: boolean;
    /** "New seasons" went into an untouched Balanced or Personal once, likewise. */
    homeSeasonsAdded?: boolean;
    /** How a manga's Discussions are sorted. */
    threadSort?: ThreadSortKey;
  };
}

export const SETTINGS_VERSION = 1;

/** The tables each setting lived in before `settings`. */
export const LEGACY_TABLES = [
  "theme",
  "home-layout",
  "manga-list-view",
  "extension-repos",
] as const;

type Raw = Record<string, unknown> | undefined;

const section = (raw: unknown): Raw =>
  raw && typeof raw === "object" ? (raw as Record<string, unknown>) : undefined;

/** Fills each section a stored value lacks, from another build or none. */
export function normalizeSettings(raw: unknown): Settings {
  const root = section(raw);
  const theme = section(root?.theme);
  const mangaList = section(root?.mangaList);
  const repos = section(root?.extensions)?.repos;
  const sources = section(root?.sources);
  const device = section(root?.device);
  const gistId = section(root?.localCatalog)?.gistId;
  const dns = device?.dns as DnsId | undefined;
  const id = typeof device?.id === "string" ? device.id : undefined;
  const folder = typeof device?.folder === "string" ? device.folder : undefined;
  const syncInterval =
    typeof device?.syncInterval === "number" ? device.syncInterval : undefined;
  const listRefreshedAt =
    typeof device?.listRefreshedAt === "number"
      ? device.listRefreshedAt
      : undefined;
  const refresh = section(mangaList?.refresh);
  const downloadsIn = ["sync", "folder", "device"].includes(
    device?.downloadsIn as string,
  )
    ? (device?.downloadsIn as Settings["device"]["downloadsIn"])
    : undefined;
  const downloadsFolder =
    typeof device?.downloadsFolder === "string"
      ? device.downloadsFolder
      : undefined;
  const listOptions = normalizeListOptions(device?.mangaList);
  const updateCheck =
    typeof device?.updateCheck === "boolean" ? device.updateCheck : undefined;
  const updateCheckedAt =
    typeof device?.updateCheckedAt === "number"
      ? device.updateCheckedAt
      : undefined;
  const newChapterNotifications =
    typeof device?.newChapterNotifications === "boolean"
      ? device.newChapterNotifications
      : undefined;
  return {
    version: typeof root?.version === "number" ? root.version : 0,
    theme: {
      family: (theme?.family as ThemeFamilyId) ?? THEME_FAMILIES[0].id,
      preference: (theme?.preference as ThemePreference) ?? "system",
    },
    home: normalizeLayout(root?.home, [
      // A layout from before New seasons may predate Your reading too.
      ...(device?.homeReadingAdded === true && device?.homeSeasonsAdded === true
        ? []
        : ["reading" as const]),
      ...(device?.homeSeasonsAdded === true ? [] : ["seasons" as const]),
    ]),
    mangaList: {
      density: (mangaList?.density as Density) ?? DEFAULT_DENSITY,
      title: (mangaList?.title as TitlePosition) ?? "split",
      refresh: {
        onOpen: typeof refresh?.onOpen === "boolean" ? refresh.onOpen : true,
        minutes:
          typeof refresh?.minutes === "number" && refresh.minutes > 0
            ? refresh.minutes
            : 15,
      },
    },
    extensions: {
      repos: Array.isArray(repos) ? repos.map(storedRepo) : [],
    },
    sources: {
      autoPick:
        typeof sources?.autoPick === "boolean" ? sources.autoPick : true,
      languages: Array.isArray(sources?.languages)
        ? sources.languages.filter((code) => typeof code === "string")
        : [],
      slowSkip: typeof sources?.slowSkip === "number" ? sources.slowSkip : 60,
    },
    localCatalog: {
      ...((typeof gistId === "string" || gistId === null) && { gistId }),
    },
    device: {
      ...(dns && { dns }),
      ...(id && { id }),
      ...(folder && { folder }),
      ...(syncInterval !== undefined && { syncInterval }),
      ...(listRefreshedAt !== undefined && { listRefreshedAt }),
      ...(downloadsIn && { downloadsIn }),
      ...(downloadsFolder && { downloadsFolder }),
      ...(listOptions && { mangaList: listOptions }),
      ...(updateCheck !== undefined && { updateCheck }),
      ...(updateCheckedAt !== undefined && { updateCheckedAt }),
      ...(newChapterNotifications !== undefined && { newChapterNotifications }),
      ...(device?.homeReadingAdded === true && { homeReadingAdded: true }),
      ...(device?.homeSeasonsAdded === true && { homeSeasonsAdded: true }),
      ...(isThreadSort(device?.threadSort) && {
        threadSort: device.threadSort,
      }),
    },
  };
}

/** The settings the per-setting tables held, read through `read`. */
export function migrateLegacy(
  read: (table: (typeof LEGACY_TABLES)[number]) => unknown,
): Partial<Settings> {
  const theme = section(read("theme"));
  const home = read("home-layout");
  const mangaList = read("manga-list-view");
  const repos = read("extension-repos");
  return {
    ...(theme && {
      theme: {
        family: theme.family,
        preference: theme.preference,
      } as Settings["theme"],
    }),
    ...(home !== undefined && { home: home as HomeLayout }),
    ...(mangaList !== undefined && {
      mangaList: mangaList as Settings["mangaList"],
    }),
    ...(Array.isArray(repos) && { extensions: { repos } }),
  };
}

/**
 * Once per device (`version` 0): copies what the old tables held into
 * `settings$`, then deletes them. `open` reads a table and deletes it.
 */
export function moveLegacyIn(
  settings$: Observable<Settings>,
  open: (table: (typeof LEGACY_TABLES)[number]) => {
    value: unknown;
    delete: () => void;
  },
) {
  if (settings$.version.peek() !== 0) return;
  const tables = LEGACY_TABLES.map((name) => [name, open(name)] as const);
  const legacy = Object.fromEntries(tables);
  settings$.set(
    normalizeSettings({
      ...settings$.peek(),
      ...migrateLegacy((name) => legacy[name].value),
      version: SETTINGS_VERSION,
    }),
  );
  for (const [, table] of tables) table.delete();
}
