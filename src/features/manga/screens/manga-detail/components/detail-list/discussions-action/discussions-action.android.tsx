import { Row, TextButton } from "@expo/ui/jetpack-compose";
import {
  fillMaxWidth,
  padding,
  semantics,
} from "@expo/ui/jetpack-compose/modifiers";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import { THREAD_SORTS } from "@/features/manga/utils/threads";
import { SplitButton } from "../../split-button";
import type { DiscussionsActionProps } from "./discussions-action";
import { discussionsMenu } from "./utils";

function SortButton({
  label,
  onPress,
}: {
  label: string;
  onPress?: () => void;
}) {
  return (
    <TextButton
      onClick={onPress}
      modifiers={[semantics({ contentDescription: `Sort, ${label}` })]}
    >
      <Row verticalAlignment="center" horizontalArrangement={{ spacedBy: 4 }}>
        <Text
          style={{ typography: "labelLarge" }}
          modifiers={[clearAndSetSemantics()]}
        >
          {label}
        </Text>
        <Icon name={Icons.chevronDown} size={18} color="inherit" />
      </Row>
    </TextButton>
  );
}

/** The action at the row's end, as Chapters has its source. */
export function DiscussionsAction({
  mangaId,
  sortKey,
  onSort,
  onNewThread,
}: DiscussionsActionProps) {
  return (
    <Row
      horizontalArrangement="end"
      verticalAlignment="center"
      modifiers={[fillMaxWidth(), padding(0, 20, 0, 12)]}
    >
      {onNewThread ? (
        <SplitButton
          label="New thread"
          onPress={onNewThread}
          menu={discussionsMenu(sortKey, onSort, mangaId)}
          menuLabel={`Sort, ${THREAD_SORTS[sortKey].label}`}
        />
      ) : (
        <Menu items={discussionsMenu(sortKey, onSort, mangaId)}>
          <SortButton label={THREAD_SORTS[sortKey].label} />
        </Menu>
      )}
    </Row>
  );
}
