import { clip, Shapes, size } from "@expo/ui/jetpack-compose/modifiers";
import {
  type ComponentProps,
  cloneElement,
  type ReactNode,
  useState,
} from "react";
import { DropdownMenu } from "@/components/native/jetpack-compose/dropdown-menu";
import { Image } from "@/components/native/jetpack-compose/image";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { useColors } from "../badge/badge.android";
import { Dialog } from "../dialog";
import { Icon } from "../icon";
import { useMenuDialogState } from "./hooks/use-menu-dialog";
import type { ContextMenuProps, MenuAction, MenuProps } from "./menu";
import { toSegments } from "./utils";

/**
 * M3 Expressive dropdown menu (`modules/dropdown-menu`), a rounded segment per
 * group. The trigger keeps its look and gets `onPress` and `expanded`.
 */
export function Menu({ items, children, selection = "radio" }: MenuProps) {
  const [open, setOpen] = useState(false);
  return (
    <DropdownFor
      items={items}
      selection={selection}
      open={open}
      setOpen={setOpen}
    >
      {cloneElement(children, { onPress: () => setOpen(true), expanded: open })}
    </DropdownFor>
  );
}

/** Compose has no context menu: this menu, opened by a long press, or a tap where it has none. */
export function ContextMenu({
  items,
  children,
  selection = "radio",
  disabled,
}: ContextMenuProps) {
  const [open, setOpen] = useState(false);
  return (
    <DropdownFor
      items={items}
      selection={selection}
      open={open}
      setOpen={setOpen}
    >
      {cloneElement(children, {
        onLongPress: disabled ? undefined : () => setOpen(true),
        onPress: children.props.onPress ?? (() => setOpen(true)),
      })}
    </DropdownFor>
  );
}

function DropdownFor({
  items,
  selection,
  open,
  setOpen,
  children,
}: Required<Pick<MenuProps, "items" | "selection">> & {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** The trigger, already wired to open it. */
  children: ReactNode;
}) {
  const { rows, pending, close } = useMenuDialogState(items);
  const segments = toSegments(rows);
  const m3 = useThemeM3Colors();

  return (
    <>
      <DropdownMenu expanded={open} onDismiss={() => setOpen(false)}>
        <DropdownMenu.Trigger>{children}</DropdownMenu.Trigger>
        {segments.map((segment, index) => {
          const mode = segment.selection ?? selection;
          return (
            <DropdownMenu.Group
              key={segment.heading ?? index}
              index={index}
              count={segments.length}
              heading={segment.heading}
            >
              {segment.items.map((item, row) => (
                <Item
                  key={item.label}
                  trailing={item.trailing}
                  label={item.label}
                  index={row}
                  count={segment.items.length}
                  checked={item.checked}
                  selection={mode}
                  enabled={!item.disabled}
                  // Disabled, it takes M3's disabled color like any row.
                  destructive={item.destructive && !item.disabled}
                  onPress={() => {
                    // A checkbox row stays open so several can be toggled.
                    if (item.checked === undefined || mode === "radio") {
                      setOpen(false);
                    }
                    item.onPress();
                  }}
                >
                  {item.image ? (
                    <Image
                      source={{ uri: item.image }}
                      modifiers={[size(24, 24), clip(Shapes.RoundedCorner(4))]}
                    />
                  ) : (
                    item.icon && (
                      <Icon
                        name={item.icon}
                        color={
                          item.destructive && !item.disabled
                            ? m3.error
                            : "inherit"
                        }
                      />
                    )
                  )}
                </Item>
              ))}
            </DropdownMenu.Group>
          );
        })}
      </DropdownMenu>

      {pending?.onPressMode === "dialog" && (
        <Dialog
          {...pending.dialogConfig}
          open
          onOpenChange={(next) => {
            if (!next) close();
          }}
          role={pending.destructive ? "destructive" : undefined}
          onConfirm={pending.onPress}
        />
      )}
    </>
  );
}

/** Its own component: the counts' colors come from hooks, two at most. */
function Item({
  trailing = [],
  ...props
}: Omit<ComponentProps<typeof DropdownMenu.Item>, "trailing"> &
  Pick<MenuAction, "trailing">) {
  const first = useColors(trailing[0]?.color ?? "secondary");
  const second = useColors(trailing[1]?.color ?? "secondary");
  return (
    <DropdownMenu.Item
      {...props}
      trailing={trailing.slice(0, 2).map(({ label }, i) => {
        const { container, content } = i ? second : first;
        return { label, containerColor: container, contentColor: content };
      })}
    />
  );
}
