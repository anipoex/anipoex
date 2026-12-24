import {
  Button,
  HStack,
  Spacer,
  SwipeActions,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityHidden,
  accessibilityLabel,
  buttonStyle,
  foregroundStyle,
  lineLimit,
  opacity,
  padding,
  tint,
} from "@expo/ui/swift-ui/modifiers";
import { Computed } from "@legendapp/state/react";
import { useRouter } from "expo-router";
import { memo, useState } from "react";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
import { Text } from "@/components/native/swift-ui/text";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import { Icon, Icons, sfSymbol } from "@/components/ui/icon";
import { ContextMenu } from "@/components/ui/menu";
import { ProgressRing } from "@/components/ui/progress-ring";
import {
  type DownloadState,
  downloadFraction,
  queuedMangaKey,
} from "@/features/downloads";
import { chapterMeta } from "@/features/manga/utils/continue-label";
import { readerHref } from "@/features/manga/utils/source-list-href";
import { useThemeColor } from "@/hooks/use-theme-color";
import type { ChapterItemProps } from "./chapter-item";
import { useChapterDownload } from "./hooks/use-chapter-download";
import { useChapterPage } from "./hooks/use-chapter-page";
import { useChapterRead } from "./hooks/use-chapter-read";
import { useIsNext } from "./hooks/use-is-next";
import {
  chapterItems,
  DELETE_ALL_DIALOG,
  DELETE_DIALOG,
  downloadItems,
  STATE_ICONS,
} from "./utils/download-items";

/** Tap opens the reader; download actions are behind a swipe and the long-press menu. */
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
  const [primary, destructive] = useThemeColor(["primary", "destructive"]);
  const { state, key, actions } = useChapterDownload(
    manga,
    source,
    chapter,
    page,
  );
  // Both deletes confirm in the row's alert, which the swipe opens too.
  const [deleting, setDeleting] = useState(false);
  // Apart from `deleting`, or the alert's text would change as it closes.
  const [all, setAll] = useState(false);
  const askDelete = (every: boolean) => () => {
    setAll(every);
    setDeleting(true);
  };
  const rowActions = {
    ...actions,
    remove: askDelete(false),
    removeAll: askDelete(true),
  };
  const items = source ? downloadItems(state, rowActions, false) : [];
  const swipes = source ? chapterItems(state, rowActions, false) : [];

  const row = (
    <Button
      onPress={() =>
        router.push(readerHref(queuedMangaKey({ manga }), chapter.id))
      }
      modifiers={[buttonStyle("plain")]}
    >
      {/* A plain button only takes touches on its label, so the
          label fills the row. */}
      <HStack
        spacing={8}
        modifiers={[padding({ vertical: 16, horizontal: 16 }), ...ROW_FILL]}
      >
        {/* Dims the text, not the row: the download status stays full. */}
        <VStack
          alignment="leading"
          spacing={2}
          modifiers={read ? [opacity(0.64)] : undefined}
        >
          <HStack spacing={6}>
            {read && (
              <HStack spacing={-7}>
                <Icon
                  name={Icons.read}
                  size={12}
                  color={primary}
                  modifiers={[accessibilityLabel("Read")]}
                />
                <Icon
                  name={Icons.read}
                  size={12}
                  color={primary}
                  modifiers={[accessibilityHidden()]}
                />
              </HStack>
            )}
            {next && <Badge color="primary" />}
            <Text weight="medium" modifiers={[lineLimit(1)]}>
              {chapter.title}
            </Text>
          </HStack>
          <Text
            textStyle="subheadline"
            modifiers={[foregroundStyle("secondary")]}
          >
            {chapterMeta(chapter, page)}
          </Text>
        </VStack>
        <Spacer />
        {/* No trigger: a wrapped row would open the alert on every tap. It
            hangs off its own spacer, beside the row's, and only the swipe or
            menu row opens it. */}
        {(state === "local" || state === "cloud") && (
          <Dialog
            {...(all ? DELETE_ALL_DIALOG : DELETE_DIALOG)}
            alert
            role="destructive"
            open={deleting}
            onOpenChange={setDeleting}
            onConfirm={all ? actions.removeAll : actions.remove}
          />
        )}
        {next && <Badge color="primary">Next</Badge>}
        <DownloadStatus state={state} progressKey={key} />
      </HStack>
    </Button>
  );

  return (
    <SwipeActions>
      {items.length > 0 ? <ContextMenu items={items}>{row}</ContextMenu> : row}
      {swipes.length > 0 && (
        <SwipeActions.Actions edge="trailing" allowsFullSwipe={false}>
          {/* The menu's rows by their verb alone: the row says what they act
              on. No destructive role: SwiftUI would delete the row before the
              alert confirms. */}
          {swipes.map((item) => (
            <Button
              key={item.label}
              label={item.label.split(" ")[0]}
              systemImage={sfSymbol(item.icon)}
              modifiers={item.destructive ? [tint(destructive)] : []}
              onPress={item.onPress}
            />
          ))}
        </SwipeActions.Actions>
      )}
    </SwipeActions>
  );
});

const STATUS_LABELS: Record<
  Exclude<DownloadState, "none" | "running" | "paused">,
  string
> = {
  queued: "Download queued",
  failed: "Download failed",
  local: "Downloaded",
  cloud: "In the cloud",
};

/** State only, no action: the trailing edge of an iOS row. */
function DownloadStatus({
  state,
  progressKey,
}: {
  state: DownloadState;
  progressKey: string;
}) {
  const [primary, destructive] = useThemeColor(["primary", "destructive"]);
  if (state === "none") return null;
  if (state === "running" || state === "paused") {
    return (
      <Computed>
        {() => (
          <ProgressRing
            value={downloadFraction(progressKey)}
            icon={state === "paused" ? Icons.pause : Icons.download}
          />
        )}
      </Computed>
    );
  }
  const label = accessibilityLabel(STATUS_LABELS[state]);
  return (
    <Icon
      name={STATE_ICONS[state]}
      color={
        state === "failed"
          ? destructive
          : state === "local"
            ? primary
            : undefined
      }
      modifiers={[
        label,
        ...(state === "queued" || state === "cloud"
          ? [foregroundStyle("secondary")]
          : []),
      ]}
    />
  );
}
