import { HStack, Spacer } from "@expo/ui/swift-ui";
import { accessibilityLabel } from "@expo/ui/swift-ui/modifiers";
import { Text } from "@/components/native/swift-ui/text";
import { Menu } from "@/components/ui/menu";
import { THREAD_SORTS } from "@/features/manga/utils/threads";
import { SplitButton } from "../../split-button";
import type { DiscussionsActionProps } from "./discussions-action";
import { discussionsMenu } from "./utils";

/** A `Section` header: the action at its end, as Chapters has its source. */
export function DiscussionsAction({
  mangaId,
  sortKey,
  onSort,
  onNewThread,
}: DiscussionsActionProps) {
  return (
    <HStack spacing={12}>
      <Spacer />
      {onNewThread ? (
        <SplitButton
          label="New thread"
          onPress={onNewThread}
          menu={discussionsMenu(sortKey, onSort, mangaId)}
          menuLabel={`Sort, ${THREAD_SORTS[sortKey].label}`}
        />
      ) : (
        <Menu items={discussionsMenu(sortKey, onSort, mangaId)}>
          <Text
            textStyle="subheadline"
            weight="medium"
            modifiers={[
              accessibilityLabel(`Sort, ${THREAD_SORTS[sortKey].label}`),
            ]}
          >
            {THREAD_SORTS[sortKey].label}
          </Text>
        </Menu>
      )}
    </HStack>
  );
}
