import { Stack } from "expo-router";
import { Typography } from "panelui-native/components/typography";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { IconName } from "@/components/ui/icon";
import { Icons, sfSymbol } from "@/components/ui/icon";
import type { MenuAction, MenuItem } from "@/components/ui/menu";
import {
  deselectAll,
  invertSelection,
  selectAll,
} from "@/features/manga/state/select-mode";
import { useSelectActions } from "./hooks/use-select-actions";
import { useSelectFacts } from "./hooks/use-select-facts";
import { alertConfirm } from "./utils/alert-confirm";
import { selectMenus } from "./utils/select-menus";

const press = (row: MenuAction) => () =>
  row.onPressMode === "dialog"
    ? alertConfirm(
        { ...row.dialogConfig, destructive: row.destructive },
        row.onPress,
      )
    : row.onPress();

/** Rows inline: `Stack.Toolbar` reads only elements, never a component. */
function rows(items: MenuItem[]): ReactNode[] {
  return items.map((item, index) =>
    "items" in item ? (
      <Stack.Toolbar.Menu
        // biome-ignore lint/suspicious/noArrayIndexKey: groups have no id
        key={index}
        inline
        title={"heading" in item ? item.heading : undefined}
      >
        {rows(item.items)}
      </Stack.Toolbar.Menu>
    ) : (
      <Stack.Toolbar.MenuAction
        key={item.label}
        icon={sfSymbol(item.icon)}
        isOn={item.checked}
        destructive={item.destructive}
        disabled={item.disabled}
        onPress={press(item)}
      >
        {item.label}
      </Stack.Toolbar.MenuAction>
    ),
  );
}

/** A submenu of the actions menu, its rows inline. */
function submenu(title: string, icon: IconName, items?: MenuItem[]) {
  return (
    items && (
      <Stack.Toolbar.Menu key={title} title={title} icon={sfSymbol(icon)}>
        {rows(items)}
      </Stack.Toolbar.Menu>
    )
  );
}

/**
 * As Photos: a bottom toolbar in the hidden tab bar's place, the selection
 * menu, the count and the actions menu; the header only adds a close button.
 */
export function SelectToolbar() {
  const facts = useSelectFacts();
  const menus = selectMenus(facts, useSelectActions(alertConfirm));

  return (
    <Stack.Toolbar placement="bottom">
      <Stack.Toolbar.Menu
        icon={sfSymbol(Icons.select)}
        accessibilityLabel="Selection"
      >
        <Stack.Toolbar.MenuAction
          icon={sfSymbol(Icons.selectAll)}
          onPress={selectAll}
        >
          Select All
        </Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction
          icon={sfSymbol(Icons.deselectAll)}
          onPress={deselectAll}
        >
          Deselect All
        </Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction
          icon={sfSymbol(Icons.invertSelection)}
          onPress={invertSelection}
        >
          Invert Selection
        </Stack.Toolbar.MenuAction>
      </Stack.Toolbar.Menu>
      <Stack.Toolbar.Spacer />
      <Stack.Toolbar.View hidesSharedBackground>
        {/* The bar item takes this view's size: unsized, it measures 0. */}
        <View className="h-9 w-36 items-center justify-center">
          <Typography type="body" className="font-semibold">
            {`${facts.count} Selected`}
          </Typography>
        </View>
      </Stack.Toolbar.View>
      <Stack.Toolbar.Spacer />
      {/* Not the header's ellipsis: this one acts on the selection. */}
      <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="Actions">
        {submenu("Download", Icons.download, menus.download)}
        {submenu("Status", Icons.list, menus.status)}
        {submenu("Custom lists", Icons.customList, menus.lists)}
        {rows(menus.more)}
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
  );
}
