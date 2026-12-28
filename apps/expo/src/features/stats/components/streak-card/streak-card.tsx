import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { View } from "react-native";
import { Icon, Icons } from "@/components/ui/icon";
import type { ReadingStats } from "../../hooks/use-reading-stats";
import { daysLabel, streakLabel } from "../../utils/reading-stats";

export interface StreakCardProps {
  stats: ReadingStats;
  /** The line under the streak; "Reading streak" when left out. */
  caption?: string;
  /**
   * Opens Stats; the card is then its button.
   * @platform ios
   * @platform android
   */
  onPress?: () => void;
}

/** The streak, a line under it, and a strip of the last 14 days. */
export function StreakCard({ stats, caption }: StreakCardProps) {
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
      <View role="img" aria-label={daysLabel(days)} className="flex-row gap-1">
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
    </View>
  );
}
