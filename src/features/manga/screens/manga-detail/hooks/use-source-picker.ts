import { useValue } from "@legendapp/state/react";
import { useRouter } from "expo-router";
import { Icons } from "@/components/ui/icon";
import type { MenuItem } from "@/components/ui/menu";
import { toast } from "@/components/ui/toast";
import { useAllInstalledSources } from "@/features/extensions";
import { useOpenOffsetSheet } from "@/features/manga/components/offset-sheet/hooks/use-offset-sheet";
import { offsetItems } from "@/features/manga/components/offset-sheet/utils";
import { useSourceMatch } from "@/features/manga/hooks/use-source-match";
import { useSourceSearch } from "@/features/manga/hooks/use-source-search";
import { useTrackingEntry } from "@/features/manga/hooks/use-tracking-entry";
import { exclusions$ } from "@/features/manga/state/exclusions";
import { probes$ } from "@/features/manga/state/probes";
import {
  offsetEditable as canEditOffset,
  countedProbes,
} from "@/features/manga/state/season-offsets";
import { restoreMatch, source$ } from "@/features/manga/state/source";
import {
  aheadLabel,
  chaptersAheadOf,
  latestChapterOf,
} from "@/features/manga/utils/latest-chapter";
import { mangaKey } from "@/features/manga/utils/manga-key";
import { openSourcePage } from "@/features/manga/utils/open-source-page";
import { sourceListHref } from "@/features/manga/utils/source-list-href";
import { spoken } from "@/features/manga/utils/spoken";
import type { SourcePickerManga } from "../components/source-picker";
import { switchItems } from "../utils/switch-items";

/** The picked source, the source list that changes it, and its menu. */
export function useSourcePicker(manga: SourcePickerManga) {
  const router = useRouter();
  const sources = useAllInstalledSources();
  const { match } = useSourceMatch(mangaKey("anilist", manga.id));
  const search = useSourceSearch(manga);
  const read = useTrackingEntry(manga.mediaListEntry?.id)?.progress ?? 0;
  const source = sources.find((entry) => entry.id === match?.sourceId);
  const ahead = useValue(() =>
    chaptersAheadOf(mangaKey("anilist", manga.id), read),
  );
  // A string: a scan's probes re-render the picker only when its rows change.
  const othersKey = useValue(() => {
    const key = mangaKey("anilist", manga.id);
    return JSON.stringify(
      match
        ? switchItems(
            sources,
            match.sourceId,
            latestChapterOf(key, read),
            read,
            exclusions$[key].get() ?? {},
            countedProbes(key, probes$[key].get() ?? {}),
          )
        : [],
    );
  });
  const others = JSON.parse(othersKey) as ReturnType<typeof switchItems>;

  const openOffset = useOpenOffsetSheet(manga.id);
  const webManga = source ? match?.manga : undefined;
  const offsetEditable = useValue(
    () => !!source && canEditOffset(mangaKey("anilist", manga.id), source.id),
  );

  const switchTo = (id: string, name: string) => {
    const previous = source$[manga.id].peek();
    void search.select(id);
    toast(`Switched to ${name}`, {
      action: {
        label: "Undo",
        onAction: () => restoreMatch(mangaKey("anilist", manga.id), previous),
      },
    });
  };

  const open = () => router.push(sourceListHref(mangaKey("anilist", manga.id)));

  const menu: MenuItem[] = [
    // Only a matched manga on an installed source has a page to open.
    ...(source && webManga && match
      ? [
          {
            items: [
              {
                label: "Open website",
                icon: Icons.website,
                onPress: () =>
                  void openSourcePage(match.sourceId, webManga.url),
              },
              ...offsetItems(webManga.url, offsetEditable, () =>
                openOffset({ id: match.sourceId, name: source.name }),
              ),
            ],
          },
        ]
      : []),
    {
      heading: "Switch to",
      items: others.length
        ? others.map((item) => ({
            label: item.name,
            image: item.iconUrl,
            trailing: [
              {
                label: `c.${item.latest}`,
                color: "secondary",
                accessibilityLabel: spoken(`c.${item.latest}`),
              },
              ...(item.unread > 0
                ? [
                    {
                      label: `+${item.unread}`,
                      color: item.ahead ? "success" : "secondary",
                      accessibilityLabel: spoken(`+${item.unread}`),
                    } as const,
                  ]
                : []),
            ],
            onPress: () => switchTo(item.id, item.name),
          }))
        : [
            {
              label: match ? "No other source matched" : "No source matched",
              disabled: true,
              onPress() {},
            },
          ],
    },
    { label: "More sources…", onPress: open },
  ];

  return {
    label: source?.name ?? "Source",
    /** Chapters only another source has, past `read` too; 0 when none. */
    ahead,
    menu,
    menuLabel:
      ahead > 0 ? `Switch source, ${aheadLabel(ahead)}` : "Switch source",
    open,
  };
}
