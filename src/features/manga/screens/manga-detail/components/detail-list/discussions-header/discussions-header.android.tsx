import { Row, TextButton } from "@expo/ui/jetpack-compose";
import { padding, semantics, weight } from "@expo/ui/jetpack-compose/modifiers";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { heading } from "@/components/native/jetpack-compose/heading";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import { THREAD_SORTS } from "@/features/manga/utils/threads";
import { SplitButton } from "../../split-button";
import type { DiscussionsHeaderProps } from "./discussions-header";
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

/** "Discussions" as a heading, with its sort and the forum link in a menu. */
export function DiscussionsHeader({
  mangaId,
  sortKey,
  onSort,
  onNewThread,
}: DiscussionsHeaderProps) {
  return (
    <Row verticalAlignment="center" modifiers={[padding(4, 24, 0, 8)]}>
      <Text
        style={{ typography: "titleLarge" }}
        modifiers={[weight(1), heading()]}
      >
        Discussions
      </Text>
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
