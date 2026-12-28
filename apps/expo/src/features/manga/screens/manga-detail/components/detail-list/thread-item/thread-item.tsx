import { useRouter } from "expo-router";
import { Typography } from "panelui-native/components/typography";
import { Frame } from "panelui-web/frame";
import { memo } from "react";
import { View } from "react-native";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ContextMenu } from "@/components/ui/menu";
import { mangaKey } from "@/features/manga/utils/manga-key";
import { type ThreadSummary, threadHref } from "@/features/manga/utils/threads";
import { threadMenu } from "./utils";

export interface ThreadItemProps {
  thread: ThreadSummary;
  mangaId: number;
  /**
   * Its place in the list, for its corners.
   * @platform android
   */
  index?: number;
  /**
   * Ends the group: a boolean, so a new page re-renders only the old last row.
   * @platform android
   */
  last?: boolean;
}

/** A thread of the manga's forum; a tap opens it as a sheet. */
export const ThreadItem = memo(function ThreadItem({
  thread,
  mangaId,
}: ThreadItemProps) {
  const router = useRouter();
  return (
    <ContextMenu items={threadMenu(thread)}>
      <Frame.Row
        onClick={() =>
          router.push(threadHref(mangaKey("anilist", mangaId), thread.id))
        }
        aria-label={thread.spoken}
      >
        <Frame.Content>
          <View className="flex-row items-center gap-3">
            <Avatar src={thread.avatar} name={thread.author} size="sm" />
            <View className="min-w-0 flex-1">
              <Frame.Title as="p" className="line-clamp-2 whitespace-normal!">
                {thread.title}
              </Frame.Title>
              <Frame.Description>{thread.meta}</Frame.Description>
            </View>
          </View>
        </Frame.Content>
        <Frame.Actions>
          {thread.sticky && <Badge color="primary">Pinned</Badge>}
          <Typography type="body-sm" muted>
            {thread.replies}
          </Typography>
        </Frame.Actions>
      </Frame.Row>
    </ContextMenu>
  );
});
