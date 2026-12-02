import { Stack } from "expo-router";
import {
  Children,
  type ComponentProps,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import type { IconName } from "@/components/ui/icon";
import type { MenuAction, MenuItem } from "@/components/ui/menu";
import { noop } from "@/utils/utils";

export type StackToolbarProps = ComponentProps<typeof Stack.Toolbar>;
export type ToolbarButtonProps = ComponentProps<typeof Stack.Toolbar.Button>;
export type ToolbarMenuProps = ComponentProps<typeof Stack.Toolbar.Menu>;
type ToolbarMenuActionProps = ComponentProps<typeof Stack.Toolbar.MenuAction>;

/** A `Stack.Toolbar.MenuAction` with its label already resolved. */
export interface ToolbarAction {
  label: string;
  icon?: ToolbarMenuActionProps["icon"];
  disabled?: boolean;
  isOn?: boolean;
  destructive?: boolean;
  onPress?: () => void;
  /** A nested `Stack.Toolbar.Menu`: its own rows. */
  items?: ToolbarAction[];
}

export type ToolbarItem =
  | { kind: "button"; key: string; props: ToolbarButtonProps }
  | {
      kind: "menu";
      key: string;
      props: ToolbarMenuProps;
      actions: ToolbarAction[];
    };

export interface Toolbar {
  placement: NonNullable<StackToolbarProps["placement"]>;
  items: ToolbarItem[];
}

function warn(message: string) {
  if (process.env.NODE_ENV !== "production") {
    console.warn(`Toolbar: ${message}`);
  }
}

function isToolbarButton(
  child: ReactNode,
): child is ReactElement<ToolbarButtonProps> {
  return isValidElement(child) && child.type === Stack.Toolbar.Button;
}

function isToolbarMenu(
  child: ReactNode,
): child is ReactElement<ToolbarMenuProps> {
  return isValidElement(child) && child.type === Stack.Toolbar.Menu;
}

function isToolbarMenuAction(
  child: ReactNode,
): child is ReactElement<ToolbarMenuActionProps> {
  return isValidElement(child) && child.type === Stack.Toolbar.MenuAction;
}

/** Toolbar items are icon-only, so their label is what a screen reader gets. */
function labelOf(
  props: { accessibilityLabel?: string; children?: ReactNode },
  fallback: string,
) {
  if (props.accessibilityLabel) return props.accessibilityLabel;
  const { children } = props;
  if (typeof children === "string" || typeof children === "number") {
    return String(children);
  }
  return fallback;
}

function toActions(children: ReactNode): ToolbarAction[] {
  return Children.toArray(children).flatMap<ToolbarAction>((child, index) => {
    if (isToolbarMenu(child)) {
      if (child.props.hidden) return [];
      return {
        label: labelOf(
          { ...child.props, children: child.props.title },
          `Menu ${index + 1}`,
        ),
        icon: child.props.icon,
        disabled: child.props.disabled,
        items: toActions(child.props.children),
      };
    }
    if (!isToolbarMenuAction(child) || child.props.hidden) return [];
    return {
      label: labelOf(child.props, `Action ${index + 1}`),
      icon: child.props.icon,
      disabled: child.props.disabled,
      isOn: child.props.isOn,
      destructive: child.props.destructive,
      onPress: child.props.onPress,
    };
  });
}

function toMenuAction(action: ToolbarAction): MenuAction {
  return {
    label: action.label,
    icon: action.icon as IconName,
    disabled: action.disabled,
    destructive: action.destructive,
    checked: action.isOn,
    onPress: action.onPress ?? noop,
  };
}

export function toMenuItems(actions: ToolbarAction[]): MenuItem[] {
  return actions.map((action) =>
    action.items
      ? {
          label: action.label,
          icon: action.icon as IconName,
          disabled: action.disabled,
          items: action.items.map(toMenuAction),
        }
      : toMenuAction(action),
  );
}

/**
 * Flattens a `<Stack.Toolbar>` for platforms that draw it themselves. Only
 * `Button` and `Menu` survive: `Spacer`, `View` and the rest are native-only.
 */
export function readToolbar(toolbar: ReactNode): Toolbar | null {
  if (!isValidElement<StackToolbarProps>(toolbar)) {
    warn("expected a <Stack.Toolbar> element; received something else.");
    return null;
  }

  const { placement = "bottom", children } = toolbar.props;

  const items = Children.toArray(children).flatMap<ToolbarItem>(
    (child, index) => {
      if (isToolbarButton(child)) {
        if (child.props.hidden) return [];
        return {
          kind: "button",
          key: String(child.key ?? `button-${index}`),
          props: child.props,
        };
      }
      if (isToolbarMenu(child)) {
        if (child.props.hidden) return [];
        return {
          kind: "menu",
          key: String(child.key ?? `menu-${index}`),
          props: child.props,
          actions: toActions(child.props.children),
        };
      }
      warn(`dropping a child that is not a Button or a Menu.`);
      return [];
    },
  );

  return { placement, items };
}

export { labelOf };
