import { ContextMenu as BaseContextMenu } from "@base-ui/react/context-menu";
import { Image } from "expo-image";
import { cn } from "panelui-native/utils/cn";
import { Menu as PanelMenu } from "panelui-web/menu";
import {
  cloneElement,
  Fragment,
  type HTMLAttributes,
  type ReactElement,
  useState,
} from "react";
import { StyleSheet, View } from "react-native";
import { BADGE_TINT, type SemanticColor } from "../colors";
import { Dialog, type DialogProps } from "../dialog";
import { Icon, type IconName } from "../icon";
import { useMenuDialogState } from "./hooks/use-menu-dialog";
import { asPress, isGroup, isPressable, isSubmenu } from "./utils";

// panelui-web rows don't wrap: a long title breaks lines within max-w-72.
const ROW = "whitespace-normal";

// The single-confirm form: a menu row confirms one action.
export type MenuItemDialogConfig = Pick<
  Extract<DialogProps, { confirmLabel: string }>,
  "title" | "description" | "confirmLabel"
>;

interface MenuItemBase {
  label: string;
  /** Runs on select — or on confirm, when `onPressMode` is `"dialog"`. */
  onPress: () => void;
  /** Build it with `Icon.select`: a bare name resolves on one platform. */
  icon?: IconName;
  /** Colors the row, and the dialog's confirm button along with it. */
  destructive?: boolean;
  disabled?: boolean;
  /** Draws a checkmark. The row still reports through `onPress`. */
  checked?: boolean;
  /**
   * Counts at a plain row's end, two at most; `secondary` is neutral. iOS
   * can't color menu text: they're the subtitle there, with no row icon.
   */
  trailing?: {
    label: string;
    color: SemanticColor;
    /** Read instead of a shorthand `label` ("chapter 12" for `c.12`). */
    accessibilityLabel?: string;
  }[];
  /** A remote image for the icon; none on iOS, whose menus draw only symbols. */
  image?: string;
}

/**
 * A row is either a plain action or one that confirms through a dialog first.
 * The menu owns that dialog's open state, so a caller never wires one up.
 */
export type MenuAction = MenuItemBase &
  (
    | { onPressMode?: "default"; dialogConfig?: never }
    | { onPressMode: "dialog"; dialogConfig: MenuItemDialogConfig }
  );

/**
 * A row that opens more rows, one level deep: nested on iOS and web. Android's
 * dropdown has no submenus, so there its rows join the list as `Label: row`.
 */
export interface MenuSubmenu {
  label: string;
  icon?: IconName;
  disabled?: boolean;
  items: MenuAction[];
  /** Its checked rows; the menu's when left out. */
  selection?: MenuSelection;
}

/**
 * How checked rows are marked: `radio` picks one of them, `checkbox` toggles
 * each. Every row closes the menu; native menus show a checkmark either way.
 */
export type MenuSelection = "radio" | "checkbox";

/**
 * Rows under an optional heading: a `Section` on iOS, `Menu.Group` on web.
 * Android lists the heading as a disabled row.
 */
export interface MenuGroup {
  heading?: string;
  items: MenuAction[];
}

export type MenuItem = MenuAction | MenuSubmenu | MenuGroup;

export interface MenuProps {
  items: MenuItem[];
  /**
   * Native: it takes `onPress`. Web: a DOM button, or a Pressable passed with
   * an `onPress` prop, which gets the click as its press.
   */
  children: ReactElement<{
    onPress?: (event?: PressEvent) => void;
    onLongPress?: (event?: PressEvent) => void;
    /**
     * Whether the menu is open, so a split button stays checked.
     * @platform android
     */
    expanded?: boolean;
  }>;
  /** @platform web */
  align?: "start" | "center" | "end";
  /** @default "radio" */
  selection?: MenuSelection;
}

export interface ContextMenuProps
  extends Pick<MenuProps, "items" | "selection"> {
  /** What it opens from, keeping its own press: SwiftUI content on iOS, a DOM element on web. */
  children: MenuProps["children"];
  /** Opens nothing; the tree stays the same, so a SwiftUI card doesn't remount. */
  disabled?: boolean;
}

type PressEvent = { currentTarget?: unknown; preventDefault?: () => void };

function RowIcon({ name }: { name?: IconName }) {
  return name ? <Icon name={name} size={16} /> : null;
}

function ActionItem({
  destructive,
  checked,
  disabled,
  onPress,
  label,
  icon,
  trailing,
  image,
}: MenuAction) {
  if (checked !== undefined) {
    return (
      <PanelMenu.CheckboxItem
        className={ROW}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onPress}
        closeOnClick
      >
        <RowIcon name={icon} />
        {label}
      </PanelMenu.CheckboxItem>
    );
  }

  return (
    <PanelMenu.Item
      className={ROW}
      disabled={disabled}
      variant={destructive ? "destructive" : "default"}
      onClick={onPress}
    >
      {image ? (
        <View className="size-4 overflow-hidden rounded-sm">
          <Image source={image} style={StyleSheet.absoluteFill} />
        </View>
      ) : (
        <RowIcon name={icon} />
      )}
      {label}
      {trailing?.map(({ label, color, accessibilityLabel }, i) => (
        // Each badge takes `ms-auto`: only the first pushes to the end.
        <PanelMenu.Badge
          key={label}
          className={cn(BADGE_TINT[color], i > 0 && "ms-0")}
        >
          <span aria-hidden={!!accessibilityLabel}>{label}</span>
          {accessibilityLabel && (
            <span className="sr-only">{accessibilityLabel}</span>
          )}
        </PanelMenu.Badge>
      ))}
    </PanelMenu.Item>
  );
}

const isPick = (item: MenuItem): item is MenuAction =>
  !("items" in item) && item.checked !== undefined;

/** A radio menu's checked rows join one group, where the first one sits. */
function Rows({
  rows,
  selection,
}: {
  rows: MenuItem[];
  selection: MenuSelection;
}) {
  const picks = selection === "radio" ? rows.filter(isPick) : [];
  const group = (
    <PanelMenu.RadioGroup
      key="picks"
      value={picks.find((pick) => pick.checked)?.label ?? null}
      onValueChange={(label) =>
        picks.find((pick) => pick.label === label)?.onPress()
      }
    >
      {picks.map((pick) => (
        <PanelMenu.RadioItem
          key={pick.label}
          value={pick.label}
          className={ROW}
          disabled={pick.disabled}
          closeOnClick
        >
          <RowIcon name={pick.icon} />
          {pick.label}
        </PanelMenu.RadioItem>
      ))}
    </PanelMenu.RadioGroup>
  );

  return rows.map((item, index) => {
    if (item === picks[0]) return group;
    if (picks.includes(item as MenuAction)) return null;
    // A group is set off by a line on each side, as an iOS Section is.
    const edge = index > 0 && (isGroup(item) || isGroup(rows[index - 1]));
    return (
      <Fragment
        key={"label" in item ? item.label : `group-${item.heading ?? index}`}
      >
        {edge && <PanelMenu.Separator />}
        <RowItem item={item} selection={selection} />
      </Fragment>
    );
  });
}

function RowItem({
  item,
  selection,
}: {
  item: MenuItem;
  selection: MenuSelection;
}) {
  if (isGroup(item)) {
    return (
      <PanelMenu.Group>
        {item.heading && (
          <PanelMenu.GroupLabel>{item.heading}</PanelMenu.GroupLabel>
        )}
        <Rows rows={item.items} selection={selection} />
      </PanelMenu.Group>
    );
  }
  if (!isSubmenu(item)) return <ActionItem {...item} />;

  return (
    <PanelMenu.Sub>
      <PanelMenu.SubTrigger className={ROW} disabled={item.disabled}>
        <RowIcon name={item.icon} />
        {item.label}
      </PanelMenu.SubTrigger>
      <PanelMenu.SubContent className="glass-sheet!">
        <Rows rows={item.items} selection={item.selection ?? selection} />
      </PanelMenu.SubContent>
    </PanelMenu.Sub>
  );
}

function PendingDialog({
  pending,
  close,
}: Pick<ReturnType<typeof useMenuDialogState>, "pending" | "close">) {
  if (pending?.onPressMode !== "dialog") return null;
  return (
    <Dialog
      {...pending.dialogConfig}
      open
      onOpenChange={(next) => {
        if (!next) close();
      }}
      role={pending.destructive ? "destructive" : undefined}
      onConfirm={pending.onPress}
    />
  );
}

const popupClass = (items: MenuItem[]) =>
  // `!`: bg-popover shares the layer, in an order we don't control.
  cn("glass-sheet! max-w-72", items.some(isSubmenu) && "min-w-56");

type TriggerChild = ReactElement<
  HTMLAttributes<Element> & { onPress?: unknown; onLongPress?: unknown }
>;

/**
 * Rows are data, not children: the native menus take only action rows, so a
 * `ReactNode` label, `description` or `shortcut` has nowhere to go.
 *
 * @see https://panelui.dev/docs/web/components/menu
 */
export function Menu({
  items,
  children,
  align = "end",
  selection = "radio",
}: MenuProps) {
  const { rows, pending, close } = useMenuDialogState(items);
  const [open, setOpen] = useState(false);

  return (
    <>
      <PanelMenu open={open} onOpenChange={setOpen}>
        <PanelMenu.Trigger
          render={
            isPressable(children)
              ? (props) =>
                  cloneElement(
                    children as TriggerChild,
                    asPress(props, children),
                  )
              : children
          }
        />
        <PanelMenu.Content align={align} className={popupClass(items)}>
          <Rows rows={rows} selection={selection} />
        </PanelMenu.Content>
      </PanelMenu>

      <PendingDialog pending={pending} close={close} />
    </>
  );
}

/**
 * Base UI's context menu (right-click, long touch) in panelui-web's menu parts, which it shares.
 * @see https://base-ui.com/react/components/context-menu
 */
export function ContextMenu({
  items,
  children,
  selection = "radio",
  disabled,
}: ContextMenuProps) {
  const { rows, pending, close } = useMenuDialogState(items);

  return (
    <>
      <BaseContextMenu.Root disabled={disabled}>
        <BaseContextMenu.Trigger render={children} />
        <PanelMenu.Content className={popupClass(items)}>
          <Rows rows={rows} selection={selection} />
        </PanelMenu.Content>
      </BaseContextMenu.Root>
      <PendingDialog pending={pending} close={close} />
    </>
  );
}
