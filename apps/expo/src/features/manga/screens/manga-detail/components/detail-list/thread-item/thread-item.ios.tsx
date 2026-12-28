import { Button, HStack, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityHint,
  accessibilityLabel,
  buttonStyle,
  fixedSize,
  foregroundStyle,
  frame,
  lineLimit,
  multilineTextAlignment,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { useRouter } from "expo-router";
import { memo } from "react";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
import { Text } from "@/components/native/swift-ui/text";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ContextMenu } from "@/components/ui/menu";
import { mangaKey } from "@/features/manga/utils/manga-key";
import { threadHref } from "@/features/manga/utils/threads";
import type { ThreadItemProps } from "./thread-item";
import { threadMenu } from "./utils";

/** A row of the detail's `List`; a tap opens the thread as a sheet. */
export const ThreadItem = memo(function ThreadItem({
  thread,
  mangaId,
}: ThreadItemProps) {
  const router = useRouter();
  return (
    <ContextMenu items={threadMenu(thread)}>
      <Button
        onPress={() =>
          router.push(threadHref(mangaKey("anilist", mangaId), thread.id))
        }
        modifiers={[
          buttonStyle("plain"),
          accessibilityLabel(thread.spoken),
          accessibilityHint("Opens the thread"),
        ]}
      >
        <HStack
          spacing={12}
          modifiers={[padding({ vertical: 12, horizontal: 16 }), ...ROW_FILL]}
        >
          <Avatar src={thread.avatar} name={thread.author} size="sm" />
          <VStack
            alignment="leading"
            spacing={2}
            modifiers={[frame({ maxWidth: Infinity, alignment: "leading" })]}
          >
            <Text
              weight="medium"
              modifiers={[
                lineLimit(2),
                multilineTextAlignment("leading"),
                fixedSize({ horizontal: false, vertical: true }),
              ]}
            >
              {thread.title}
            </Text>
            <Text
              textStyle="subheadline"
              modifiers={[foregroundStyle("secondary"), lineLimit(1)]}
            >
              {thread.meta}
            </Text>
          </VStack>
          {thread.sticky && <Badge color="primary">Pinned</Badge>}
          <Text
            textStyle="subheadline"
            modifiers={[foregroundStyle("secondary")]}
          >
            {String(thread.replies)}
          </Text>
        </HStack>
      </Button>
    </ContextMenu>
  );
});
