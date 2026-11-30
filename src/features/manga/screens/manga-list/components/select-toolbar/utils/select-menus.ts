import { Icons } from "@/components/ui/icon";
import type { MenuAction, MenuItem } from "@/components/ui/menu";
import { MANGA_STATUS_ENTRIES } from "@/features/manga/constants";
import type { MediaListStatus } from "@/graphql/types.generated";
import { LIST_ICONS } from "../../../constants";

export type DownloadPick = "next" | "unread" | "all";

/** What the selection holds, read when a toolbar draws. */
export interface SelectFacts {
  count: number;
  /** The status every picked manga shares. */
  status?: MediaListStatus;
  /** Each custom list: in all, some or none of the picked manga. */
  lists: { name: string; state: "on" | "mixed" | "off" }[];
  /** Picked manga whose source is installed here, and with downloads. */
  withSource: number;
  withDownloads: number;
  /** A source runtime: none in a plain browser. */
  sources: boolean;
}

export interface SelectActions {
  download: (pick: DownloadPick) => void;
  setStatus: (status: MediaListStatus) => void;
  /** `on` adds to the list, otherwise removes from it. */
  setList: (name: string, on: boolean) => void;
  manageLists: () => void;
  scan: (everything: boolean) => void;
  deleteDownloads: () => void;
  remove: () => void;
}

const PICKS: { label: string; pick: DownloadPick }[] = [
  { label: "Next chapter", pick: "next" },
  { label: "Unread", pick: "unread" },
  { label: "All", pick: "all" },
];

/**
 * The four toolbar menus. A row that can't run on this selection is disabled,
 * not left out, so the buttons laid out inline keep their place.
 */
export function selectMenus(
  facts: SelectFacts,
  actions: SelectActions,
): {
  download: MenuItem[];
  status: MenuItem[];
  /** Undefined with no custom lists: Manage lists… goes to More. */
  lists?: MenuItem[];
  more: MenuItem[];
} {
  const none = facts.count === 0;
  const manage: MenuAction = {
    label: "Manage lists…",
    icon: Icons.listEdit,
    onPress: actions.manageLists,
  };

  const download: MenuItem[] = [
    {
      heading: `${facts.withSource} of ${facts.count} have a source`,
      items: PICKS.map(({ label, pick }) => ({
        label,
        icon: Icons.download,
        disabled: facts.withSource === 0,
        onPress: () => actions.download(pick),
      })),
    },
  ];

  const status: MenuItem[] = MANGA_STATUS_ENTRIES.map(([key, label]) => ({
    label,
    icon: LIST_ICONS[key],
    checked: facts.status === key,
    disabled: none,
    onPress: () => actions.setStatus(key),
  }));

  // A mixed list adds to all; on removes from all.
  const lists: MenuItem[] | undefined = facts.lists.length
    ? [
        {
          items: facts.lists.map(({ name, state }) => ({
            label: name,
            icon: state === "mixed" ? Icons.minus : undefined,
            checked: state === "on",
            disabled: none,
            onPress: () => actions.setList(name, state !== "on"),
          })),
        },
        { items: [manage] },
      ]
    : undefined;

  const more: MenuItem[] = [
    ...(facts.sources
      ? [
          {
            items: [
              {
                label: "Scan for new chapters",
                icon: Icons.scanList,
                disabled: none,
                onPress: () => actions.scan(false),
              },
              {
                label: "Rescan everything",
                icon: Icons.refresh,
                disabled: none,
                onPress: () => actions.scan(true),
              },
            ],
          },
        ]
      : []),
    {
      items: [
        {
          label: "Delete downloads",
          icon: Icons.trash,
          disabled: facts.withDownloads === 0,
          onPress: actions.deleteDownloads,
        },
      ],
    },
    ...(lists ? [] : [{ items: [manage] }]),
    {
      items: [
        {
          label: "Remove from list",
          icon: Icons.trash,
          destructive: true,
          disabled: none,
          onPress: actions.remove,
        },
      ],
    },
  ];

  return { download, status, lists, more };
}
