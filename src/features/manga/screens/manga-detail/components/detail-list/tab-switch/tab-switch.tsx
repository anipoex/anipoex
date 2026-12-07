import { Tabs } from "panelui-web/tabs";
import { DETAIL_TABS, type DetailTab } from "../../../utils/detail-tab";

export interface TabSwitchProps {
  /** The chapters' count, in their tab's label. */
  total: number;
  tab: DetailTab;
  onTab: (tab: DetailTab) => void;
  /**
   * Each tab's element id, for its panel's `aria-labelledby`.
   * @platform web
   */
  tabId?: (tab: DetailTab) => string;
  /**
   * Community's panel: the chapters are list cells with no parent of their own.
   * @platform web
   */
  panelId?: string;
}

/** The detail's tabs, scrolling sideways when they outgrow the row. */
export function TabSwitch({
  total,
  tab,
  onTab,
  tabId,
  panelId,
}: TabSwitchProps) {
  return (
    <Tabs
      value={tab}
      onValueChange={(value) => onTab(value as DetailTab)}
      className="min-w-0 gap-0 max-sm:w-full"
      variant="pills"
    >
      <Tabs.List
        aria-label="Manga detail"
        className="max-w-full overflow-x-auto *:shrink-0"
      >
        {DETAIL_TABS.map(({ key, label }) => (
          <Tabs.Trigger
            key={key}
            value={key}
            id={tabId?.(key)}
            aria-controls={
              key === "community" && tab === key ? panelId : undefined
            }
            aria-label={key === "chapters" ? `${label}, ${total}` : undefined}
          >
            {label}
            {key === "chapters" && <Tabs.Badge>{total}</Tabs.Badge>}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
    </Tabs>
  );
}
