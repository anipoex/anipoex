import {
  Button,
  Section,
  ContextMenu as SwiftUIContextMenu,
  Menu as SwiftUIMenu,
  Text,
  Toggle,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  disabled as disabledModifier,
} from "@expo/ui/swift-ui/modifiers";
import type { JSX } from "react";
import { Dialog } from "../dialog";
import { EnsureHost } from "../host";
import { sfSymbol } from "../icon";
import { useMenuDialogState } from "./hooks/use-menu-dialog";
import type { ContextMenuProps, MenuAction, MenuItem, MenuProps } from "./menu";
import { isGroup, isSubmenu } from "./utils";

function actionRow(item: MenuAction) {
  const modifiers = item.disabled ? [disabledModifier(true)] : undefined;

  const counts = item.trailing?.map(({ label }) => label).join(" · ");
  const spokenCounts = item.trailing
    ?.map(({ label, accessibilityLabel }) => accessibilityLabel ?? label)
    .join(", ");
  if (item.checked === undefined && counts) {
    // A menu draws a label's second text as its subtitle.
    return (
      <Button
        key={item.label}
        role={item.destructive ? "destructive" : undefined}
        // VoiceOver reads only a menu label's first text.
        modifiers={[
          ...(modifiers ?? []),
          accessibilityLabel(`${item.label}, ${spokenCounts}`),
        ]}
        onPress={item.onPress}
      >
        <Text>{item.label}</Text>
        <Text>{counts}</Text>
      </Button>
    );
  }

  return item.checked === undefined ? (
    <Button
      key={item.label}
      label={item.label}
      systemImage={sfSymbol(item.icon)}
      role={item.destructive ? "destructive" : undefined}
      modifiers={modifiers}
      onPress={item.onPress}
    />
  ) : (
    <Toggle
      key={item.label}
      label={item.label}
      systemImage={sfSymbol(item.icon)}
      isOn={item.checked}
      onIsOnChange={item.onPress}
      modifiers={modifiers}
    />
  );
}

/** The rows, groups as sections and submenus as nested menus. */
function menuRows(rows: MenuItem[]) {
  return rows.map((item, index) =>
    isGroup(item) ? (
      <Section key={`group-${item.heading ?? index}`} title={item.heading}>
        {item.items.map(actionRow)}
      </Section>
    ) : isSubmenu(item) ? (
      <SwiftUIMenu
        key={item.label}
        label={item.label}
        systemImage={sfSymbol(item.icon)}
        modifiers={item.disabled ? [disabledModifier(true)] : undefined}
      >
        {item.items.map(actionRow)}
      </SwiftUIMenu>
    ) : (
      actionRow(item)
    ),
  );
}

/**
 * The trigger is SwiftUI content, not an `RNHostView`: an RN view nested in the
 * label stays unmeasured, so invisible. The menu owns the tap, not the trigger.
 *
 * @see https://docs.expo.dev/versions/latest/sdk/ui/swift-ui/menu/
 */
export function Menu({ items, children }: MenuProps) {
  const { rows, pending, close } = useMenuDialogState(items);

  const menu = <SwiftUIMenu label={children}>{menuRows(rows)}</SwiftUIMenu>;

  return withDialog(menu, items, pending, close);
}

/** A confirming row makes the menu the dialog's trigger: on an `EmptyView` it never presents. */
function withDialog(
  menu: JSX.Element,
  items: MenuItem[],
  pending: ReturnType<typeof useMenuDialogState>["pending"],
  close: () => void,
) {
  const confirms = items
    .flatMap((item) => ("items" in item ? item.items : [item]))
    .some((item) => item.onPressMode === "dialog");
  if (!confirms) {
    return <EnsureHost matchContents>{menu}</EnsureHost>;
  }

  const config =
    pending?.onPressMode === "dialog" ? pending.dialogConfig : undefined;

  return (
    <Dialog
      title={config?.title ?? ""}
      description={config?.description}
      confirmLabel={config?.confirmLabel ?? ""}
      role={pending?.destructive ? "destructive" : undefined}
      onConfirm={() => pending?.onPress()}
      open={!!config}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      alert
    >
      <Dialog.Trigger>{menu}</Dialog.Trigger>
    </Dialog>
  );
}

/**
 * SwiftUI's context menu: a long press opens it, a tap stays the content's.
 * @see https://docs.expo.dev/versions/latest/sdk/ui/swift-ui/contextmenu/
 */
export function ContextMenu({ items, children, disabled }: ContextMenuProps) {
  const { rows, pending, close } = useMenuDialogState(items);
  const menu = (
    <SwiftUIContextMenu>
      {/* SwiftUI presents no menu with no rows. */}
      <SwiftUIContextMenu.Items>
        {disabled ? null : menuRows(rows)}
      </SwiftUIContextMenu.Items>
      <SwiftUIContextMenu.Trigger>{children}</SwiftUIContextMenu.Trigger>
    </SwiftUIContextMenu>
  );
  return withDialog(menu, items, pending, close);
}
