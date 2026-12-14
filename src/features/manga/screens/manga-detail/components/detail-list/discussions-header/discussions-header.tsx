import { Typography } from "panelui-native/components/typography";
import { Button } from "panelui-web/button";
import { View } from "react-native";
import { Icon, Icons } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import {
  THREAD_SORTS,
  type ThreadSortKey,
} from "@/features/manga/utils/threads";
import { SplitButton } from "../../split-button";
import { discussionsMenu } from "./utils";

export interface DiscussionsHeaderProps {
  mangaId: number;
  sortKey: ThreadSortKey;
  onSort: (key: ThreadSortKey) => void;
  /** Starts a thread; none signed out. */
  onNewThread?: () => void;
}

/** "Discussions" as a heading, with its sort and the forum link in a menu. */
export function DiscussionsHeader({
  mangaId,
  sortKey,
  onSort,
  onNewThread,
}: DiscussionsHeaderProps) {
  return (
    <View className="flex-row items-center gap-2 pt-6 pb-2">
      <Typography type="h4" role="heading" className="flex-1">
        Discussions
      </Typography>
      {onNewThread ? (
        <SplitButton
          label="New thread"
          onPress={onNewThread}
          menu={discussionsMenu(sortKey, onSort, mangaId)}
          menuLabel={`Sort, ${THREAD_SORTS[sortKey].label}`}
        />
      ) : (
        <Menu items={discussionsMenu(sortKey, onSort, mangaId)} align="end">
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Sort, ${THREAD_SORTS[sortKey].label}`}
          >
            {THREAD_SORTS[sortKey].label}
            <Icon name={Icons.chevronDown} size={16} />
          </Button>
        </Menu>
      )}
    </View>
  );
}
