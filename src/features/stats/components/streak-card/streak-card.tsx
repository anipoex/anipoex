import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import type { ReactNode } from "react";
import { View } from "react-native";
import { Icon, Icons } from "@/components/ui/icon";
import type { ReadingStats } from "../../hooks/use-reading-stats";
import {
  addDays,
  daysLabel,
  shortDate,
  streakLabel,
} from "../../utils/reading-stats";

export interface StreakCardProps {
  stats: ReadingStats;
  /** The line under the streak; "Reading streak" when left out. */
  caption?: string;
  /** The strip's first day and Today under it. */
  dates?: boolean;
  /** Drawn in place of the strip, with its line under it. */
  chart?: { view: ReactNode; label: string };
  /**
   * Opens Stats; the card is then its button.
   * @platform ios
   * @platform android
   */
  onPress?: () => void;
}

/** The streak, a line under it, and a strip of the last 14 days. */
export function StreakCard({ stats, caption, dates, chart }: StreakCardProps) {
  const { days } = stats;

  return (
    <View className="gap-3 p-4">
      <View className="flex-row items-center gap-3">
        <View className="bg-primary/15 size-10 items-center justify-center rounded-xl">
          <Icon name={Icons.streak} className="text-primary" />
        </View>
        <View className="min-w-0 flex-1">
          <Typography type="h4">{streakLabel(stats.streak)}</Typography>
          <Typography type="body-sm" muted>
            {caption ?? "Reading streak"}
          </Typography>
        </View>
      </View>
      {chart ? (
        <>
          <View aria-hidden>{chart.view}</View>
          <Typography type="body-sm" muted>
            {chart.label}
          </Typography>
        </>
      ) : (
        <View
          role="img"
          aria-label={daysLabel(days)}
          className="flex-row gap-1"
        >
          {days.map((read, i) => (
            <View
              // biome-ignore lint/suspicious/noArrayIndexKey: the index is the day
              key={i}
              className={cn(
                "h-1.5 flex-1 rounded-full",
                read ? "bg-primary" : "bg-muted",
              )}
            />
          ))}
        </View>
      )}
      {dates && !chart && (
        <View className="flex-row justify-between" aria-hidden>
          <Typography type="body-xs" muted>
            {shortDate(addDays(new Date(), 1 - days.length))}
          </Typography>
          <Typography type="body-xs" muted>
            Today
          </Typography>
        </View>
      )}
    </View>
  );
}
