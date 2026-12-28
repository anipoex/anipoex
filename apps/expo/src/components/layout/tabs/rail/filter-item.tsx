import { cn } from "panelui-native/utils/cn";
import { NavRail, useNavRail } from "panelui-web/nav-rail";
import type { MouseEvent } from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import { useFollowOpen } from "./hooks/use-follow-open";

// Solid red; the variants beat NavRail's primary tint when active or folded.
const HIGHLIGHT = cn(
  "bg-destructive text-destructive-solid-foreground",
  "group-data-[active]/item:bg-destructive group-data-[active]/item:text-destructive-solid-foreground",
  "group-data-[icons-only]/item:bg-destructive",
);

export type FilterRow =
  | "rule"
  | {
      key: string;
      label: string;
      /** None or `null` hides its badge. */
      count?: number | null;
      /** Flags its count, when above 0. */
      highlight?: boolean;
      href: string;
      active: boolean;
      icon?: IconName;
      onClick: (event: MouseEvent) => void;
    };

/** A rail row with its screen's filters nested under it, open while shown. */
export function FilterItem({
  href,
  label,
  icon,
  focused,
  active,
  badge = 0,
  rows,
  onPress,
}: {
  href: string;
  label: string;
  icon: IconName;
  /** Its screen is shown: the Sub opens, and closes on leaving. */
  focused: boolean;
  active: boolean;
  /** What waits for the user: always drawn flagged. */
  badge?: number;
  rows: FilterRow[];
  onPress: (event: MouseEvent) => void;
}) {
  const { collapsed } = useNavRail();
  const [open, setOpen] = useFollowOpen(focused);

  // NavRail reads the badge, the list and `active` only from direct children.
  return (
    <NavRail.Item
      href={href}
      active={active}
      icon={<Icon name={icon} />}
      onClick={onPress}
    >
      {label}
      {badge > 0 && (
        <NavRail.Badge className={HIGHLIGHT}>{badge}</NavRail.Badge>
      )}
      {/* Folded, the list is a flyout on hover or focus and never pins. */}
      <NavRail.Sub open={open && !collapsed} onOpenChange={setOpen} heading>
        {rows.map((row, index) =>
          row === "rule" ? (
            <NavRail.Separator
              // biome-ignore lint/suspicious/noArrayIndexKey: rules have no id.
              key={`rule-${index}`}
              className="my-1 flex-1"
            />
          ) : (
            <NavRail.Item
              key={row.key}
              href={row.href}
              active={row.active}
              icon={row.icon && <Icon name={row.icon} size={16} />}
              onClick={row.onClick}
            >
              {row.label}
              {row.count != null && (
                <NavRail.Badge
                  className={
                    row.highlight && row.count > 0 ? HIGHLIGHT : undefined
                  }
                >
                  {row.count}
                </NavRail.Badge>
              )}
            </NavRail.Item>
          ),
        )}
      </NavRail.Sub>
    </NavRail.Item>
  );
}
