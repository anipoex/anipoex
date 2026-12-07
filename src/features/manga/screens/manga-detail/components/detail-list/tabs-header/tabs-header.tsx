import { cn } from "panelui-native/utils/cn";
import { Frame } from "panelui-web/frame";
import { TabSwitch, type TabSwitchProps } from "../tab-switch";

export interface TabsHeaderProps extends Required<TabSwitchProps> {
  /** The source picker, shown on Chapters. */
  action: React.ReactElement;
  /** Joins it to the chapter rows below. */
  attached: boolean;
}

/** The tabs in a card that pins under the header; Chapters adds its source. */
export function TabsHeader({
  action,
  attached,
  tab,
  ...tabs
}: TabsHeaderProps) {
  return (
    <Frame
      className={cn(
        "gutters mx-gx lg:ml-4",
        attached && "rounded-b-none border-b-0",
        "stuck:glass-chrome! stuck:glass-muted stuck:rounded-full stuck:border stuck:shadow-lg",
        tab === "chapters" && "max-sm:stuck:rounded-3xl",
      )}
    >
      {/* On a phone the source picker gets its own row; one padding for both
          tabs, so switching doesn't move them. */}
      <Frame.Header className="flex! flex-wrap items-center justify-between gap-y-2 py-0.75!">
        <TabSwitch tab={tab} {...tabs} />
        {tab === "chapters" && (
          <Frame.Action className="flex min-w-0 grow basis-20 items-center justify-end max-sm:basis-full">
            {action}
          </Frame.Action>
        )}
      </Frame.Header>
    </Frame>
  );
}
