import { Box } from "@expo/ui/jetpack-compose";
import { useRouter } from "expo-router";
import { memo } from "react";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { SegmentedListItem } from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ContextMenu } from "@/components/ui/menu";
import { mangaKey } from "@/features/manga/utils/manga-key";
import { threadHref } from "@/features/manga/utils/threads";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import type { ThreadItemProps } from "./thread-item";
import { threadMenu } from "./utils";

/** One segment of Discussions; a tap opens the thread as a sheet. */
export const ThreadItem = memo(function ThreadItem({
  thread,
  mangaId,
  index = 0,
  last = true,
}: ThreadItemProps) {
  const m3 = useThemeM3Colors();
  const router = useRouter();

  return (
    <ContextMenu items={threadMenu(thread)}>
      <SegmentedListItem
        index={index}
        count={last ? index + 1 : index + 2}
        colors={{ containerColor: m3.surfaceContainerLow }}
        onPress={() =>
          router.push(threadHref(mangaKey("anilist", mangaId), thread.id))
        }
        accessibilityLabel={thread.spoken}
      >
        <SegmentedListItem.Leading>
          <Avatar src={thread.avatar} name={thread.author} />
        </SegmentedListItem.Leading>
        <Text style={{ fontWeight: "500" }} maxLines={2} overflow="ellipsis">
          {thread.title}
        </Text>
        <SegmentedListItem.Supporting>
          <Text style={{ typography: "bodyMedium" }} maxLines={1}>
            {thread.meta}
          </Text>
        </SegmentedListItem.Supporting>
        <SegmentedListItem.Trailing>
          {/* The row's label already says both. */}
          {thread.sticky ? (
            <Box modifiers={[clearAndSetSemantics()]}>
              <Badge color="primary">Pinned</Badge>
            </Box>
          ) : (
            <Text
              style={{ typography: "labelLarge" }}
              color={m3.onSurfaceVariant}
              modifiers={[clearAndSetSemantics()]}
            >
              {String(thread.replies)}
            </Text>
          )}
        </SegmentedListItem.Trailing>
      </SegmentedListItem>
    </ContextMenu>
  );
});
