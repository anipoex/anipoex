import { Popover } from "@base-ui/react/popover";
import { Typography } from "panelui-native/components/typography";
import { Button } from "panelui-web/button";
import { View } from "react-native";
import { Icon, Icons } from "@/components/ui/icon";

export type InfoPopoverProps = {
  /** A heading over the text. */
  title?: string;
  text?: string;
  /** A bulleted list, after `text`. */
  items?: string[];
  /** A muted last paragraph. */
  note?: string;
} & (
  | {
      /** The button's and the popup's accessible name. */
      label: string;
      warning?: never;
    }
  | {
      /**
       * Makes the trigger this line of text after the icon, in the theme's
       * warning color; it is also the accessible name.
       */
      warning: string;
      label?: never;
    }
);

/** An info button that opens a small popup of help text. */
export function InfoPopover({
  label,
  title,
  text,
  items,
  note,
  warning,
}: InfoPopoverProps) {
  return (
    <Popover.Root>
      <Popover.Trigger
        render={
          warning ? (
            <Button
              size="sm"
              variant="ghost"
              className="text-warning-foreground hover:text-warning-foreground -ms-3 self-start"
            />
          ) : (
            <Button size="icon-sm" variant="ghost" aria-label={label} />
          )
        }
      >
        <Icon name={Icons.info} />
        {warning}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side="bottom"
          align={warning ? "start" : "end"}
          sideOffset={6}
          className="z-50 outline-none"
        >
          <Popover.Popup
            aria-label={label ?? warning}
            className="glass-sheet! w-72 origin-(--transform-origin) rounded-xl border p-4 shadow-lg transition-[opacity,scale] duration-150 ease-out outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none"
          >
            <View className="gap-2">
              {title && <Typography type="small">{title}</Typography>}
              {text && <Typography type="body-sm">{text}</Typography>}
              {items && (
                <View role="list" className="gap-1">
                  {items.map((item) => (
                    <Typography key={item} type="body-sm" role="listitem">
                      {`• ${item}`}
                    </Typography>
                  ))}
                </View>
              )}
              {note && (
                <Typography type="body-sm" muted>
                  {note}
                </Typography>
              )}
            </View>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
