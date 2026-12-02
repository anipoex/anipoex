import { Icons } from "@/components/ui/icon";
import type {
  MenuAction,
  MenuItemDialogConfig,
  MenuSubmenu,
} from "@/components/ui/menu";
import type { SplitBadgeProps } from "@/components/ui/split-badge";
import { downloadSegment } from "@/features/downloads/utils/download-segment";
import { type ExcludeReason, REASONS } from "@/features/manga/utils/msu";
import type { SourceActions } from "../hooks/use-source-actions";
import type { SourceStatus } from "./source-status";

const ORDER = Object.keys(REASONS) as ExcludeReason[];

const REASON_ICONS = {
  outdated: Icons.hourglass,
  "bad-numbering": Icons.warning,
  "not-matched": Icons.searchTitlesOff,
  "error-found": Icons.error,
  other: Icons.exclude,
} satisfies Record<ExcludeReason, unknown>;

/** The confirm dialog of the Excluded menu's Reset all. */
const RESET_DIALOG: MenuItemDialogConfig = {
  title: "Reset exclusions?",
  description:
    "Your manual choices for this manga are cleared too, and every source is scanned again.",
  confirmLabel: "Reset",
};

/**
 * The Excluded section's menu: a title search of its sources, retry while any
 * exclusion is automatic, then a confirmed reset; those two off during a scan.
 */
export const excludedMenuItems = (
  excluded: { pinned: boolean; source: { id: string } }[],
  busy: boolean,
  searching: boolean,
  actions: Pick<SourceActions, "retryAuto" | "resetAll" | "searchIn">,
): MenuAction[] => [
  {
    label: searching ? "Stop searching" : "Search titles",
    icon: searching ? Icons.searchTitlesOff : Icons.searchTitles,
    onPress: () => actions.searchIn(excluded.map((row) => row.source.id)),
  },
  ...(excluded.some((row) => !row.pinned)
    ? [
        {
          label: "Retry auto-excluded",
          icon: Icons.refresh,
          disabled: busy,
          onPress: actions.retryAuto,
        },
      ]
    : []),
  {
    label: "Reset all",
    icon: Icons.undo,
    destructive: true,
    disabled: busy,
    onPressMode: "dialog",
    dialogConfig: RESET_DIALOG,
    onPress: actions.resetAll,
  },
];

/** An available row's Exclude submenu, a reason per row. */
export const excludeMenu = (
  suspicious: boolean,
  onExclude: (reason: ExcludeReason) => void,
): MenuSubmenu => ({
  label: "Exclude",
  items: excludeReasons(suspicious).map((reason) => ({
    label: REASONS[reason].menu,
    icon: REASON_ICONS[reason],
    destructive: true,
    onPress: () => onExclude(reason),
  })),
});

/**
 * A failed row's See error: what the source said, then Rescan, or Include on
 * an excluded row.
 */
export const errorDialog = (
  name: string,
  error: string,
  excluded = false,
): MenuItemDialogConfig => ({
  title: `Couldn't read ${name}`,
  description: error,
  confirmLabel: excluded ? "Include" : "Rescan",
});

/**
 * What follows the badge on an available row: `c.{chapter}` (`?` when
 * suspicious), as a neutral badge, empty when missing; then the age and, for
 * a counted probe (`counted`), where its offset starts this manga's chapters
 * or that the page has none. `pieces` are those parts as drawn, each with the
 * `·` before it and no-break spaces, so a line breaks only between them.
 */
export const statusDetail = (
  { chapter, suspicious, age }: SourceStatus,
  counted?: { offset: number; earlier: boolean },
) => {
  const earlier = !!counted?.earlier;
  const chapterText =
    chapter === undefined || earlier
      ? ""
      : `c.${chapter}${suspicious ? "?" : ""}`;
  const where = earlier
    ? "only earlier seasons"
    : counted && counted.offset > 0
      ? `from ch. ${counted.offset + 1}`
      : "";
  const parts = [age, where].filter((part): part is string => !!part);
  return {
    chapter: chapterText,
    parts,
    pieces: parts.map((part, i) =>
      (i > 0 || chapterText ? `· ${part}` : part).replaceAll(" ", " "),
    ),
  };
};

/**
 * An available row's spoken label: its name, language, badges and detail,
 * without the `·` drawn between them.
 */
export const rowLabel = (
  name: string,
  lang: string | undefined,
  badges: SplitBadgeProps[],
  { chapter, parts }: ReturnType<typeof statusDetail>,
) =>
  [
    name,
    lang?.toUpperCase(),
    ...badges.map(
      (badge) =>
        badge.accessibilityLabel ??
        badge.segments.map((s) => s.label).join(" "),
    ),
    chapter,
    ...parts,
  ]
    .filter(Boolean)
    .join(", ");

/**
 * The reasons a row's menu offers, `bad-numbering` first when its numbering
 * looks wrong.
 */
export const excludeReasons = (suspicious: boolean): ExcludeReason[] =>
  suspicious
    ? ["bad-numbering", ...ORDER.filter((r) => r !== "bad-numbering")]
    : ORDER;

/** Who excluded a row, for its neutral badge beside the reason's. */
export const excludedBy = (pinned: boolean) => (pinned ? "you" : "auto");

/** The row menu's title-search item: start searching the source, or stop. */
export const searchItem = (
  source: { id: string; name: string },
  searching: boolean,
  actions: Pick<SourceActions, "searchOn" | "stopSearch">,
) =>
  searching
    ? {
        label: `Stop searching ${source.name}`,
        onPress: () => actions.stopSearch(source.id),
      }
    : {
        label: `Search on ${source.name}`,
        onPress: () => actions.searchOn(source.id),
      };

/**
 * An available row's status badge with its downloads: one pill when the
 * status is a count (`+12`, `-3`), else the word and a pill of its own.
 */
export function statusBadges(
  { label, color }: Pick<SourceStatus, "label" | "color">,
  scanning: boolean,
  downloads: number,
): SplitBadgeProps[] {
  const status = scanning
    ? { label: "scanning…", color: "secondary" as const }
    : { label, color };
  if (downloads === 0) return [{ segments: [status] }];
  const saved = {
    segments: [downloadSegment(downloads)],
    accessibilityLabel: `${downloads} downloaded`,
  };
  return !scanning && /^[+-]\d/.test(label)
    ? [
        {
          segments: [...saved.segments, status],
          accessibilityLabel: `${saved.accessibilityLabel}, ${label}`,
        },
      ]
    : [{ segments: [status] }, saved];
}

export const badgeKey = ({ segments }: SplitBadgeProps) =>
  segments.map((s) => s.label).join("|");
