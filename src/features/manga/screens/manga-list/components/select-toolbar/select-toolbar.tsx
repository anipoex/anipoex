import { useValue } from "@legendapp/state/react";
import { Typography } from "panelui-native/components/typography";
import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import { cn } from "panelui-native/utils/cn";
import { Toolbar } from "panelui-web/toolbar";
import { useEffect, useRef } from "react";
import { View } from "react-native";
import { Icon, type IconName, Icons } from "@/components/ui/icon";
import {
  Menu,
  type MenuAction,
  type MenuItem,
  type MenuSelection,
} from "@/components/ui/menu";
import {
  deselectAll,
  exitSelect,
  invertSelection,
  select$,
  selectAll,
} from "@/features/manga/state/select-mode";
import { useConfirmDialog } from "./hooks/use-confirm-dialog";
import { useSelectActions } from "./hooks/use-select-actions";
import { useSelectFacts } from "./hooks/use-select-facts";
import { selectMenus } from "./utils/select-menus";

const SELECTION = [
  { label: "Select all", icon: Icons.selectAll, onPress: selectAll },
  { label: "Deselect all", icon: Icons.deselectAll, onPress: deselectAll },
  {
    label: "Invert selection",
    icon: Icons.invertSelection,
    onPress: invertSelection,
  },
];

/** Select mode's actions, floating over the grid while it's on. */
export function SelectToolbar() {
  const active = useValue(select$.active);
  return active ? <SelectBar /> : null;
}

function ToolButton({
  label,
  icon,
  onPress,
  disabled,
  destructive,
}: MenuAction) {
  return (
    <Toolbar.Button
      label={label}
      onClick={onPress}
      disabled={disabled}
      className={cn(destructive && "text-destructive")}
    >
      <Icon name={icon ?? Icons.more} size={18} color="inherit" />
    </Toolbar.Button>
  );
}

function SelectBar() {
  const breakpoint = useBreakpoint();
  const wide = breakpoint.isAtLeast("md");
  // Below lg, beside the rail, the inline bar would scroll past its ends.
  const roomy = breakpoint.isAtLeast("lg");
  const facts = useSelectFacts();
  const { confirm, dialog } = useConfirmDialog();
  const menus = selectMenus(facts, useSelectActions(confirm));

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, [contenteditable=true]")) return;
      // Escape closes an open menu or dialog first, not select mode.
      if (document.querySelector("[role=menu], [role=alertdialog]")) return;
      if (event.key === "Escape") exitSelect();
      else if (event.key === "a" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        selectAll();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Toasts and the scan float rise above the bar instead of covering it.
  // shortcut: measured on resize only, a bar dragged by its handle is missed.
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const lift = () => {
      const top = bar.current?.getBoundingClientRect().top;
      if (top != null)
        document.body.style.setProperty(
          "--select-bar-room",
          `${window.innerHeight - top + 8}px`,
        );
    };
    lift();
    window.addEventListener("resize", lift);
    return () => {
      window.removeEventListener("resize", lift);
      document.body.style.removeProperty("--select-bar-room");
    };
  }, []);

  const menu = (
    label: string,
    icon: IconName,
    items?: MenuItem[],
    selection?: MenuSelection,
  ) =>
    items && (
      <Menu items={items} align="center" selection={selection}>
        <Toolbar.Button label={label}>
          <Icon name={icon} size={18} color="inherit" />
        </Toolbar.Button>
      </Menu>
    );
  const more = menus.more.flatMap((item) =>
    "items" in item ? item.items : [],
  );

  // Clears the dock below md, as the scan float does.
  return (
    <View
      pointerEvents="box-none"
      className="gutters px-gx pb-gb absolute inset-0 items-center justify-end"
    >
      <Toolbar
        ref={bar}
        shape="pill"
        aria-label="Selection"
        // With a handle the strip is drawn by a ::before layer: the glass goes there.
        className="before:glass-chrome! max-w-full overflow-x-auto"
      >
        {wide && <Toolbar.Handle />}
        <Toolbar.Button label="Close" shortcut="Esc" onClick={exitSelect}>
          <Icon name={Icons.close} size={18} color="inherit" />
        </Toolbar.Button>
        <Typography type="small" className="px-1 whitespace-nowrap">
          {`${facts.count} selected`}
        </Typography>
        {/* Below md the bar must fit a phone: the three share a menu. */}
        {wide
          ? SELECTION.map((row) => <ToolButton key={row.label} {...row} />)
          : menu("Selection", Icons.select, SELECTION)}
        <Toolbar.Separator />
        {menu("Download", Icons.download, menus.download)}
        {menu("Status", Icons.list, menus.status)}
        {menu("Custom lists", Icons.customList, menus.lists, "checkbox")}
        {roomy ? (
          <>
            <Toolbar.Separator />
            {more.map((row) => (
              <ToolButton key={row.label} {...row} />
            ))}
          </>
        ) : (
          menu("More", Icons.more, menus.more)
        )}
      </Toolbar>
      {dialog}
    </View>
  );
}
