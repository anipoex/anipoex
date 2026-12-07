import {
  buildHeatmapCalendar,
  HeatmapChart,
} from "panelui-native/components/heatmap-chart";
import { Typography } from "panelui-native/components/typography";
import { useWindowDimensions, View } from "react-native";
import { shortDate } from "../../../../utils/reading-stats";
import { CELL, GAP, MAX_AXIS_SCALE, ringAt, WEEKDAY_AXIS } from "./constants";
import type { StreakHeatmapProps } from "./streak-heatmap";

export function StreakHeatmap({ days }: StreakHeatmapProps) {
  const { fontScale } = useWindowDimensions();
  // Grows with the weekdays, or a larger "Tue" gets cut
  const axis = Math.ceil(
    WEEKDAY_AXIS * Math.min(Math.max(fontScale, 1), MAX_AXIS_SCALE),
  );
  const data = buildHeatmapCalendar(days, {
    start: days[0].date,
    end: days[days.length - 1].date,
    weekStartDay: 1,
  });

  return (
    <View
      className="self-start"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      <HeatmapChart
        accessible={false}
        data={data}
        binSize={CELL}
        gap={GAP}
        cornerRadius={6}
        weekStartDay={1}
        color="--color-primary"
        animationDuration={0}
      >
        <HeatmapChart.YAxis width={axis} />
        <HeatmapChart.Cells />
      </HeatmapChart>
      <View
        className="border-foreground absolute rounded-md border-2"
        style={ringAt(days.length - 1, axis)}
      />
      <View
        className="flex-row justify-between pt-1"
        style={{ marginStart: axis }}
      >
        <Typography type="body-xs" muted>
          {shortDate(days[0].date)}
        </Typography>
        <Typography type="body-xs" muted>
          Today
        </Typography>
      </View>
    </View>
  );
}
