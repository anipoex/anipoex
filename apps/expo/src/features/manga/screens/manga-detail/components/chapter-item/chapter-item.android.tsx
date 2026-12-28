import { Row } from "@expo/ui/jetpack-compose";
import { alpha, semantics } from "@expo/ui/jetpack-compose/modifiers";
import { Computed } from "@legendapp/state/react";
import { useRouter } from "expo-router";
import { memo } from "react";
import { IconButton } from "@/components/native/jetpack-compose/icon-button";
import { SegmentedListItem } from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { Badge } from "@/components/ui/badge";
import { Icon, Icons } from "@/components/ui/icon";
import { ContextMenu, Menu } from "@/components/ui/menu";
import { ProgressRing } from "@/components/ui/progress-ring";
import {
  type DownloadState,
  downloadFraction,
  queuedMangaKey,
} from "@/features/downloads";
import { chapterMeta } from "@/features/manga/utils/continue-label";
import { readerHref } from "@/features/manga/utils/source-list-href";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import type { ChapterItemProps } from "./chapter-item";
import { useChapterDownload } from "./hooks/use-chapter-download";
import { useChapterPage } from "./hooks/use-chapter-page";
import { useChapterRead } from "./hooks/use-chapter-read";
import { useIsNext } from "./hooks/use-is-next";
import { downloadLabel, STATE_ICONS } from "./utils/download-items";

export const ChapterItem = memo(function ChapterItem({
  chapter,
  manga,
  source,
  entryId,
  localProgress,
  continue$,
  index = 0,
  count = 1,
}: ChapterItemProps) {
  const router = useRouter();
  const read = useChapterRead(manga.id, entryId, chapter, localProgress);
  const page = useChapterPage(
    queuedMangaKey({ manga }),
    source?.id,
    chapter.id,
  );
  const supporting = chapterMeta(chapter, page);
  const next = useIsNext(continue$, chapter.id);
  const m3 = useThemeM3Colors();
  const download = useChapterDownload(manga, source, chapter, page);
  const { state } = download;
  const label = downloadLabel(state, chapter.title);
  const dim = read ? [alpha(0.64)] : [];

  const row = (
    <SegmentedListItem
      index={index}
      count={count}
      colors={{ containerColor: m3.surfaceContainerLow }}
      onPress={() =>
        router.push(readerHref(queuedMangaKey({ manga }), chapter.id))
      }
    >
      {/* The text dims when read, not the row: the download button stays full. */}
      <Row
        verticalAlignment="center"
        horizontalArrangement={{ spacedBy: 6 }}
        modifiers={dim}
      >
        {read && (
          <Icon
            name={Icons.read}
            size={14}
            color={m3.primary}
            modifiers={[semantics({ contentDescription: "Read" })]}
          />
        )}
        {next && <Badge color="primary" />}
        <Text style={{ fontWeight: "500" }} maxLines={1} overflow="ellipsis">
          {chapter.title}
        </Text>
      </Row>
      {/* An empty slot still takes a line and lifts the title off center. */}
      {supporting !== "" && (
        <SegmentedListItem.Supporting>
          <Text style={{ typography: "bodyMedium" }} modifiers={dim}>
            {supporting}
          </Text>
        </SegmentedListItem.Supporting>
      )}
      <SegmentedListItem.Trailing>
        <Row verticalAlignment="center" horizontalArrangement={{ spacedBy: 4 }}>
          {next && <Badge color="primary">Next</Badge>}
          {source &&
            (download.press === undefined ? (
              <Menu items={download.items}>
                <DownloadButton
                  state={state}
                  label={label}
                  progressKey={download.key}
                />
              </Menu>
            ) : (
              <DownloadButton
                state={state}
                label={label}
                progressKey={download.key}
                onPress={download.press}
              />
            ))}
        </Row>
      </SegmentedListItem.Trailing>
    </SegmentedListItem>
  );

  return download.items.length > 0 ? (
    <ContextMenu items={download.items}>{row}</ContextMenu>
  ) : (
    row
  );
});

/**
 * An icon per state; while it runs or is paused, a ring of the pages
 * downloaded with what a press does in the middle.
 */
function DownloadButton({
  state,
  label,
  progressKey = "",
  onPress,
}: {
  state: DownloadState;
  label: string;
  progressKey?: string;
  /** Set by a `Menu` when it wraps the button. */
  onPress?: () => void;
}) {
  const m3 = useThemeM3Colors();

  return (
    <IconButton
      onClick={onPress}
      modifiers={[semantics({ contentDescription: label })]}
    >
      {state === "running" || state === "paused" ? (
        <Computed>
          {() => (
            <ProgressRing
              value={downloadFraction(progressKey)}
              icon={state === "running" ? Icons.pause : Icons.play}
              paused={state === "paused"}
            />
          )}
        </Computed>
      ) : (
        <Icon
          name={STATE_ICONS[state]}
          color={
            state === "failed"
              ? m3.error
              : state === "local" || state === "cloud"
                ? m3.primary
                : "inherit"
          }
        />
      )}
    </IconButton>
  );
}
