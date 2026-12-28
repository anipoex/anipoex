import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { Button } from "panelui-web/button";
import { ButtonGroup } from "panelui-web/button-group";
import { View } from "react-native";
import { Icon, Icons } from "@/components/ui/icon";
import { Menu, type MenuItem } from "@/components/ui/menu";

export interface SplitButtonProps {
  /** The main half's text. */
  label: string;
  /** The main half's action. */
  onPress: () => void;
  /** The menu behind the arrow. */
  menu: MenuItem[];
  /** What screen readers call the arrow. */
  menuLabel: string;
  /** A small success dot on the arrow. */
  dot?: boolean;
  /**
   * Fills its row on a phone, as a select would.
   * @platform web
   */
  fill?: boolean;
  /**
   * What the pair is, for screen readers.
   * @platform web
   */
  groupLabel?: string;
}

/** A tonal pill split in two: an action, and a menu behind its arrow. */
export function SplitButton({
  label,
  onPress,
  menu,
  menuLabel,
  dot = false,
  fill = false,
  groupLabel,
}: SplitButtonProps) {
  return (
    <ButtonGroup
      aria-label={groupLabel}
      className={cn("min-w-0", fill && "max-sm:flex-1")}
    >
      <Button
        variant="secondary"
        size="sm"
        shape="pill"
        onClick={onPress}
        className={cn(
          "min-w-0 shrink",
          fill && "max-sm:flex-1 max-sm:justify-start",
        )}
      >
        {/* A long label gives way to what sits beside it. */}
        <Typography
          type="body-sm"
          weight="medium"
          numberOfLines={1}
          className="text-inherit"
        >
          {label}
        </Typography>
      </Button>
      <ButtonGroup.Separator />
      <Menu items={menu}>
        <Button
          variant="secondary"
          size="icon-sm"
          shape="pill"
          aria-label={menuLabel}
          className="relative"
        >
          <Icon name={Icons.chevronDown} size={16} />
          {dot && (
            <View className="bg-success absolute top-1 right-1 size-1.5 rounded-full" />
          )}
        </Button>
      </Menu>
    </ButtonGroup>
  );
}
