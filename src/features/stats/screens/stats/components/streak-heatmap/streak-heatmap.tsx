import { Typography } from "panelui-native/components/typography";
import { buildHeatmapCalendar, HeatmapChart } from "panelui-web/heatmap-chart";
import { View } from "react-native";
import { shortDate } from "../../../../utils/reading-stats";
import { CELL, GAP, ringAt, WEEKDAY_AXIS } from "./constants";

export interface StreakHeatmapProps {
  /** Each day from the oldest Monday to today, with its chapters. */
  days: { date: Date; count: number }[];
}

/** Stats' 8 weeks of reading as a calendar, Monday on top, today ringed. */
export function StreakHeatmap({ days }: StreakHeatmapProps) {
  const data = buildHeatmapCalendar(days, {
    start: days[0].date,
    end: days[days.length - 1].date,
    weekStartDay: 1,
  });

  return (
    <View className="self-start">
      <HeatmapChart
        data={data}
        binSize={CELL}
        gap={GAP}
        cornerRadius={6}
        weekStartDay={1}
        color="primary"
        animationDuration={0}
        // The card speaks for it, so no per-day "contributions" list
        formatCellLabel={() => null}
      >
        <HeatmapChart.YAxis width={WEEKDAY_AXIS} />
        <HeatmapChart.Cells />
      </HeatmapChart>
      <View
        className="border-foreground absolute rounded-md border-2"
        style={ringAt(days.length - 1)}
      />
      <View
        className="flex-row justify-between pt-1"
        style={{ marginStart: WEEKDAY_AXIS }}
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
