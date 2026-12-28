import { Computed } from "@legendapp/state/react";
import { useRouter } from "expo-router";
import { cn } from "panelui-native/utils/cn";
import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { memo, useState } from "react";
import { View } from "react-native";
import { Badge } from "@/components/ui/badge";
import { Icon, Icons } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import { ProgressRing } from "@/components/ui/progress-ring";
import {
  downloadFraction,
  type QueuedDownload,
  queuedMangaKey,
} from "@/features/downloads";
import { chapterMeta } from "@/features/manga/utils/continue-label";
import { readerHref } from "@/features/manga/utils/source-list-href";
import type { Chapter } from "@/features/manga/utils/to-chapters";
import type { Continue$ } from "../../hooks/use-continue";
import { useChapterDownload } from "./hooks/use-chapter-download";
import { useChapterPage } from "./hooks/use-chapter-page";
import { useChapterRead } from "./hooks/use-chapter-read";
import { useIsNext } from "./hooks/use-is-next";
import { useKeptFocus } from "./hooks/use-kept-focus";
import { downloadLabel, STATE_ICONS } from "./utils/download-items";

export interface ChapterItemProps {
  chapter: Chapter;
  /** What a download is filed under; its id is the one the reader opens with. */
  manga: QueuedDownload["manga"];
  /** The matched source; no download actions without one. */
  source: QueuedDownload["source"] | undefined;
  /** The list entry; chapters up to its progress are dimmed. */
  entryId: number | null | undefined;
  /** A local manga's progress, in place of an entry. */
  localProgress?: number;
  continue$: Continue$;
  /**
   * Its place in the list, for its corners.
   * @platform android
   */
  index?: number;
  /** @platform android */
  count?: number;
}

/** One chapter row; the list around it draws the card. */
export const ChapterItem = memo(function ChapterItem({
  chapter,
  manga,
  source,
  entryId,
  localProgress,
  continue$,
}: ChapterItemProps) {
  const router = useRouter();
  const read = useChapterRead(manga.id, entryId, chapter, localProgress);
  const page = useChapterPage(
    queuedMangaKey({ manga }),
    source?.id,
    chapter.id,
  );
  const next = useIsNext(continue$, chapter.id);
  const download = useChapterDownload(manga, source, chapter, page);
  const { state } = download;
  // The menu stays after it clears the page or deletes the download:
  // unmounted, it would drop the keyboard's focus.
  const needsMenu = !!page || state === "local" || state === "cloud";
  const [keepsMenu, setKeepsMenu] = useState(needsMenu);
  if (needsMenu && !keepsMenu) setKeepsMenu(true);
  const press = keepsMenu ? undefined : download.press;
  const { ref, within } = useKeptFocus();
  const button = (
    <Button
      ref={ref}
      size="icon"
      variant="ghost"
      onClick={press}
      shape="pill"
      aria-label={
        // It opens a menu where the state's label names a press.
        keepsMenu && download.press
          ? `Options for ${chapter.title}`
          : downloadLabel(state, chapter.title)
      }
    >
      {state === "running" || state === "paused" ? (
        <Computed>
          {() => (
            <ProgressRing
              value={downloadFraction(download.key)}
              icon={state === "running" ? Icons.pause : Icons.play}
              stroke={1.5}
            />
          )}
        </Computed>
      ) : (
        <Icon
          name={STATE_ICONS[state]}
          className={cn(
            state === "failed" && "text-destructive",
            (state === "local" || state === "cloud") && "text-primary",
          )}
        />
      )}
    </Button>
  );

  return (
    <View>
      <Frame.Row
        onClick={() =>
          router.push(readerHref(queuedMangaKey({ manga }), chapter.id))
        }
        // Dimmed, not `disabled`: a read chapter still opens.
        className={cn(
          // Room for the actions: Next's badge and the download button.
          next && source ? "pe-28.75" : next ? "pe-18.25" : source && "pe-17",
          read && "opacity-[0.64]",
          next && "shadow-[inset_3px_0_0_var(--color-primary)]",
        )}
      >
        <Frame.Content>
          <View className="flex-row items-center gap-1.5">
            {read && (
              <Icon
                name={Icons.read}
                size={14}
                className="text-primary"
                accessibilityLabel="Read"
              />
            )}
            <Frame.Title as="p" className="min-w-0 flex-1">
              {chapter.title}
            </Frame.Title>
          </View>
          <Frame.Description>{chapterMeta(chapter, page)}</Frame.Description>
        </Frame.Content>
      </Frame.Row>
      {/* Over the row, not in it: a <button> can't hold buttons. */}
      <Frame.Actions {...within} className="absolute inset-y-0 inset-e-4">
        {next && <Badge color="primary">Next</Badge>}
        {source &&
          (press === undefined ? (
            <Menu items={download.items}>{button}</Menu>
          ) : (
            button
          ))}
      </Frame.Actions>
    </View>
  );
});
