import { BarChart } from "panelui-native/components/bar-chart";
import { RNHostView } from "@/components/ui/host";
import type { PeriodStats } from "../../../utils/period";
import { chaptersLabel } from "../../../utils/reading-stats";

/** The period's chapters against the one before, as an RN island in a card. */
export function ChaptersChart({
  stats,
  compact,
  now,
  before,
}: {
  stats?: PeriodStats;
  /** Day numbers alone, where large text leaves no room for the month. */
  compact: boolean;
  now: string;
  before: string;
}) {
  return (
    // Width from the card, height from the chart's aspect ratio
    <RNHostView matchContents={{ vertical: true }}>
      <BarChart
        data={stats?.groups ?? []}
        xDataKey="label"
        yDomain={stats?.axis.domain}
        status={stats ? "ready" : "loading"}
        accessibilityLabel={stats?.summary ?? "Chapters"}
        accessibilityLabelForDatum={(row) => String(row.spoken)}
      >
        <BarChart.Skeleton bars={7} />
        <BarChart.Bar dataKey="before" color={before} />
        <BarChart.Bar dataKey="now" color={now} />
        <BarChart.XAxis
          format={(row) => String(compact ? row.short : row.label)}
        />
        <BarChart.YAxis
          ticks={stats?.axis.ticks}
          // Loading, the chart labels a 0–1 axis beside the skeleton
          format={stats ? undefined : () => ""}
        />
        <BarChart.Tooltip
          formatX={(row) => String(row.name)}
          formatValue={(value) => chaptersLabel(value)}
        />
      </BarChart>
    </RNHostView>
  );
}
