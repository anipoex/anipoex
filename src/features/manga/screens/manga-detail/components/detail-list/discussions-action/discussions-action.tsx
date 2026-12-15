import { Button } from "panelui-web/button";
import { Icon, Icons } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import {
  THREAD_SORTS,
  type ThreadSortKey,
} from "@/features/manga/utils/threads";
import { SplitButton } from "../../split-button";
import { discussionsMenu } from "./utils";

export interface DiscussionsActionProps {
  mangaId: number;
  sortKey: ThreadSortKey;
  onSort: (key: ThreadSortKey) => void;
  /** Starts a thread; none signed out. */
  onNewThread?: () => void;
}

/** New thread with the sort and forum in its menu; signed out, the menu alone. */
export function DiscussionsAction({
  mangaId,
  sortKey,
  onSort,
  onNewThread,
}: DiscussionsActionProps) {
  return onNewThread ? (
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
  );
}
