import { Popover } from "@base-ui/react/popover";
import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { Button } from "panelui-web/button";
import { useState } from "react";
import { View } from "react-native";
import { Icon, Icons } from "@/components/ui/icon";
import { copyText } from "@/utils/copy-url";
import type { TitleRow } from "../meta/utils";

export interface TitlesProps {
  /** Every title, the preferred one first; the line shows the rest. */
  titles: TitleRow[];
  /**
   * The line wraps instead of truncating.
   * @platform web
   */
  wrap?: boolean;
}

/** The other titles on one line; a tap lists them all, each one to copy. */
export function Titles({ titles, wrap }: TitlesProps) {
  const [open, setOpen] = useState(false);
  if (titles.length < 2) return null;

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <Button
            variant="ghost"
            size="sm"
            className={cn(
              "-ms-2 h-auto max-w-full min-w-0 justify-start px-2 py-1 text-start",
              wrap && "whitespace-normal",
            )}
          />
        }
      >
        <Typography
          type="body-sm"
          muted
          numberOfLines={wrap ? undefined : 1}
          className="min-w-0 shrink"
        >
          {titles
            .slice(1)
            .map((row) => row.title)
            .join(" · ")}
        </Typography>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="bottom"
          align="start"
          sideOffset={6}
          className="z-50 outline-none"
        >
          <Popover.Popup
            aria-label="Titles"
            className="glass-sheet! max-h-(--available-height) w-80 origin-(--transform-origin) overflow-y-auto rounded-xl border p-1.5 shadow-lg transition-[opacity,scale] duration-150 ease-out outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none"
          >
            {titles.map((row) => (
              <Button
                key={row.title}
                variant="ghost"
                className="h-auto w-full justify-between gap-3 px-2.5 py-2 text-start whitespace-normal"
                aria-label={`Copy ${row.label}: ${row.title}`}
                onClick={() => {
                  setOpen(false);
                  copyText(row.title, "title");
                }}
              >
                <View className="min-w-0 shrink gap-0.5">
                  <Typography type="body-xs" muted>
                    {row.label}
                  </Typography>
                  <Typography type="body-sm">{row.title}</Typography>
                </View>
                <Icon name={Icons.copy} size={14} muted />
              </Button>
            ))}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
