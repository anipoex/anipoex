import { useRouter } from "expo-router";
import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { Pressable } from "react-native";
import { PRESS } from "@/components/ui/press";
import { StreakCard } from "@/features/stats/components/streak-card";
import type { ReadingStats } from "@/features/stats/hooks/use-reading-stats";
import {
  chaptersLabel,
  daysLabel,
  streakLabel,
} from "@/features/stats/utils/reading-stats";

export interface ReadingSectionProps {
  title: string;
  stats: ReadingStats;
}

/** The streak and this week's chapters; it opens Stats. */
export function ReadingSection({ title, stats }: ReadingSectionProps) {
  const router = useRouter();
  const open = () => router.push("/stats");
  const caption = `${chaptersLabel(stats.thisWeek)} this week`;

  return (
    <Frame>
      <Frame.Header>
        <Frame.Title>{title}</Frame.Title>
        <Frame.Action>
          <Button variant="ghost" size="sm" onClick={open}>
            Stats
          </Button>
        </Frame.Action>
      </Frame.Header>
      <Frame.Panel>
        <Pressable
          role="button"
          aria-label={`${streakLabel(stats.streak)} reading streak, ${caption}. ${daysLabel(stats.days)}`}
          onPress={open}
          className={PRESS}
        >
          <StreakCard stats={stats} caption={caption} />
        </Pressable>
      </Frame.Panel>
    </Frame>
  );
}
