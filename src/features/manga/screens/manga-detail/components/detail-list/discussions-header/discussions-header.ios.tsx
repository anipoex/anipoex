import { HStack, Spacer } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityLabel,
} from "@expo/ui/swift-ui/modifiers";
import { Text } from "@/components/native/swift-ui/text";
import { Menu } from "@/components/ui/menu";
import { THREAD_SORTS } from "@/features/manga/utils/threads";
import { SplitButton } from "../../split-button";
import type { DiscussionsHeaderProps } from "./discussions-header";
import { discussionsMenu } from "./utils";

/** A `Section` header: the title, and its action as a text menu. */
export function DiscussionsHeader({
  mangaId,
  sortKey,
  onSort,
  onNewThread,
}: DiscussionsHeaderProps) {
  return (
    <HStack spacing={12}>
      <Text modifiers={[accessibilityAddTraits(["isHeader"])]}>
        Discussions
      </Text>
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
