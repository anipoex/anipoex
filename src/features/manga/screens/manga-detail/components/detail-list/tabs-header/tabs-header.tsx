import { cn } from "panelui-native/utils/cn";
import { Frame } from "panelui-web/frame";
import { TabSwitch, type TabSwitchProps } from "../tab-switch";

export interface TabsHeaderProps extends Required<TabSwitchProps> {
  /** The tab's own control: Chapters' source, Discussions' New thread. */
  action?: React.ReactElement;
  /** Joins it to the chapter rows below. */
  attached: boolean;
  /** Chapters alone, titled, for a manga with no AniList tabs. */
  chaptersOnly?: boolean;
}

/** The tabs in a card that pins under the header, with the tab's action. */
export function TabsHeader({
  action,
  attached,
  chaptersOnly,
  tab,
  ...tabs
}: TabsHeaderProps) {
  return (
    <Frame
      className={cn(
        "gutters mx-gx lg:ml-4",
        attached && "rounded-b-none border-b-0",
        "stuck:glass-chrome! stuck:glass-muted stuck:rounded-full stuck:border stuck:shadow-lg",
        action && "max-sm:stuck:rounded-3xl",
      )}
    >
      {/* On a phone the action gets its own row; one padding for every
          tab, so switching doesn't move them. */}
      <Frame.Header className="flex! flex-wrap items-center justify-between gap-y-2 py-0.75!">
        {chaptersOnly ? (
          <Frame.Title>
            {tabs.total > 0 ? `Chapters (${tabs.total})` : "Chapters"}
          </Frame.Title>
        ) : (
          <TabSwitch tab={tab} {...tabs} />
        )}
        {action && (
          <Frame.Action className="flex min-w-0 grow basis-20 items-center justify-end max-sm:basis-full">
            {action}
          </Frame.Action>
        )}
      </Frame.Header>
    </Frame>
  );
}
