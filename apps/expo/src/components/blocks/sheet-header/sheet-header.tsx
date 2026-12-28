import { Button } from "panelui-web/button";
import { ButtonGroup } from "panelui-web/button-group";
import { Sheet } from "panelui-web/sheet";
import type { ReactNode } from "react";
import { View } from "react-native";
import { Badge } from "@/components/ui/badge";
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
  disabled?: boolean;
  /** A spinner in the icon's place; the button keeps its size. */
  loading?: boolean;
}

export interface SheetHeaderProps {
  title: string;
  /** A badge after the title, read with it. */
  count?: number;
  /** A line under the title, like a count; a node for live text. */
  subtitle?: ReactNode;
  actions?: SheetHeaderAction[];
  /** After the actions: a control that isn't a button (an info popover). */
  accessory?: ReactNode;
  /** Full width under the title row. */
  children?: ReactNode;
}

/** A sheet's title row: title, optional subtitle, trailing icon actions. */
export function SheetHeader({
  title,
  count,
  subtitle,
  actions = [],
  accessory,
  children,
}: SheetHeaderProps) {
  return (
    <View className="gap-1 p-4">
      {/* A lone title centers on the buttons; a title and subtitle top-align. */}
      <View
        className={
          subtitle == null
            ? "flex-row items-center gap-2"
            : "flex-row items-start gap-2"
        }
      >
        <Sheet.Header className="min-w-0 flex-1 p-0">
          <Sheet.Title className="line-clamp-2">
            {title}
            {count != null && (
              <>
                {" "}
                <Badge>{count}</Badge>
              </>
            )}
          </Sheet.Title>
          {subtitle != null && (
            <Sheet.Description>{subtitle}</Sheet.Description>
          )}
        </Sheet.Header>
        {actions.length > 0 && (
          <ButtonGroup
            aria-label={`${title} actions`}
            className="glass-chrome rounded-full! border **:rounded-full!"
          >
            {actions.map((action) => (
              <ActionButton key={action.label} {...action} />
            ))}
          </ButtonGroup>
        )}
        {accessory}
      </View>
      {children}
    </View>
  );
}

function ActionButton({
  icon,
  label,
  onPress,
  menu,
  selected,
  disabled,
  loading,
}: SheetHeaderAction) {
  const button = (
    <Button
      variant={selected ? "secondary" : "ghost"}
      size="icon"
      aria-label={label}
      aria-pressed={selected}
      title={label}
      disabled={disabled}
      loading={loading}
      onClick={menu ? undefined : onPress}
    >
      <Icon name={icon} />
    </Button>
  );

  return menu ? <Menu items={menu}>{button}</Menu> : button;
}
