import { Button } from "panelui-web/button";
import { ButtonGroup } from "panelui-web/button-group";
import { Sheet } from "panelui-web/sheet";
import { View } from "react-native";
import { Icon, type IconName } from "@/components/ui/icon";
import { Menu, type MenuItem } from "@/components/ui/menu";

export interface SheetHeaderAction {
  icon: IconName;
  label: string;
  onPress?: () => void;
  /** Opens these items instead of calling `onPress`. */
  menu?: MenuItem[];
  /** Makes it a toggle: tinted and read as on while true. */
  selected?: boolean;
}

export interface SheetHeaderProps {
  title: string;
  /** A line under the title, like a count. */
  subtitle?: string;
  actions?: SheetHeaderAction[];
}

/** A sheet's title row: title, optional subtitle, trailing icon actions. */
export function SheetHeader({
  title,
  subtitle,
  actions = [],
}: SheetHeaderProps) {
  return (
    <View className="flex-row items-start gap-2 p-4">
      <Sheet.Header className="min-w-0 flex-1 p-0">
        <Sheet.Title>{title}</Sheet.Title>
        {subtitle != null && <Sheet.Description>{subtitle}</Sheet.Description>}
      </Sheet.Header>
      {actions.length > 0 && (
        <ButtonGroup className="glass-chrome rounded-full! border **:rounded-full!">
          {actions.map((action) => (
            <ActionButton key={action.label} {...action} />
          ))}
        </ButtonGroup>
      )}
    </View>
  );
}

function ActionButton({
  icon,
  label,
  onPress,
  menu,
  selected,
}: SheetHeaderAction) {
  const button = (
    <Button
      variant={selected ? "secondary" : "ghost"}
      size="icon"
      aria-label={label}
      aria-pressed={selected}
      title={label}
      onClick={menu ? undefined : onPress}
    >
      <Icon name={icon} />
    </Button>
  );

  return menu ? <Menu items={menu}>{button}</Menu> : button;
}
