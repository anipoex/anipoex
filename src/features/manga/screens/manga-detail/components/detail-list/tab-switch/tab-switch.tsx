import { Tabs } from "panelui-web/tabs";
import { useEffect, useRef } from "react";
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
   * Community's or Reviews' panel: the chapters are list cells with no parent.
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
  const root = useRef<HTMLDivElement>(null);
  // Centers the chosen tab in the row, which large text or a link can leave
  // past its edge; the page itself doesn't scroll.
  useEffect(() => {
    const list = root.current?.querySelector("[data-slot=tabs-list]");
    const active =
      list?.querySelectorAll<HTMLElement>("[role=tab]")[
        DETAIL_TABS.findIndex(({ key }) => key === tab)
      ];
    if (!list || !active) return;
    const left =
      active.getBoundingClientRect().left - list.getBoundingClientRect().left;
    list.scrollLeft += left - (list.clientWidth - active.offsetWidth) / 2;
  }, [tab]);

  return (
    <Tabs
      ref={root}
      value={tab}
      onValueChange={(value) => onTab(value as DetailTab)}
      className="min-w-0 gap-0 max-sm:w-full"
      variant="pills"
    >
      <Tabs.List
        aria-label="Manga detail"
        // Three tabs and a 4-digit count fit 360 px; more scroll sideways.
        className="max-w-full overflow-x-auto *:shrink-0 max-sm:gap-0.5 max-sm:*:gap-1! max-sm:*:px-1.5!"
      >
        {DETAIL_TABS.map(({ key, label }) => (
          <Tabs.Trigger
            key={key}
            value={key}
            id={tabId?.(key)}
            aria-controls={
              key !== "chapters" && tab === key ? panelId : undefined
            }
            aria-label={
              key === "chapters" && total > 0 ? `${label}, ${total}` : undefined
            }
          >
            {label}
            {key === "chapters" && total > 0 && (
              <Tabs.Badge>{total}</Tabs.Badge>
            )}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
    </Tabs>
  );
}
