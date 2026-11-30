import {
  HorizontalFloatingToolbar,
  IconButton,
} from "@expo/ui/jetpack-compose";
import { align, padding } from "@expo/ui/jetpack-compose/modifiers";
import { useValue } from "@legendapp/state/react";
import { useEffect } from "react";
import { Icon, type IconName, Icons } from "@/components/ui/icon";
import { Menu, type MenuItem, type MenuSelection } from "@/components/ui/menu";
import { toastInset$ } from "@/components/ui/toast";
import { select$ } from "@/features/manga/state/select-mode";
import { useConfirmDialog } from "./hooks/use-confirm-dialog";
import { useSelectActions } from "./hooks/use-select-actions";
import { useSelectFacts } from "./hooks/use-select-facts";
import { selectMenus } from "./utils/select-menus";

/** The toolbar's 16 dp gap, its 64 dp height and 8 dp over it. */
const TOAST_INSET = 88;

/** The house menu hands its trigger `onPress`; Compose takes `onClick`. */
function ToolButton({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress?: () => void;
}) {
  return (
    <IconButton onClick={onPress}>
      <Icon name={icon} accessibilityLabel={label} color="inherit" />
    </IconButton>
  );
}

/**
 * Android: M3 Expressive's vibrant floating toolbar, centered above the
 * navigation bar. Renders inside the screen's Host.
 */
export function SelectToolbar() {
  const active = useValue(select$.active);
  return active ? <FloatingBar /> : null;
}

function FloatingBar() {
  const { confirm, dialog } = useConfirmDialog();
  const menus = selectMenus(useSelectFacts(), useSelectActions(confirm));
  useEffect(() => {
    toastInset$.set(TOAST_INSET);
    return () => toastInset$.set(0);
  }, []);

  const action = (
    label: string,
    icon: IconName,
    items?: MenuItem[],
    selection?: MenuSelection,
  ) =>
    items && (
      <Menu items={items} selection={selection}>
        <ToolButton icon={icon} label={label} />
      </Menu>
    );

  return (
    <>
      {dialog}
      <HorizontalFloatingToolbar
        variant="vibrant"
        modifiers={[align("bottomCenter"), padding(0, 0, 0, 16)]}
      >
        {action("Download", Icons.download, menus.download)}
        {action("Status", Icons.list, menus.status)}
        {action("Custom lists", Icons.customList, menus.lists, "checkbox")}
        {action("More", Icons.more, menus.more)}
      </HorizontalFloatingToolbar>
    </>
  );
}
