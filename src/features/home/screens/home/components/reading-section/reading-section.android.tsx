import { Box, Column } from "@expo/ui/jetpack-compose";
import { padding } from "@expo/ui/jetpack-compose/modifiers";
import { useRouter } from "expo-router";
import { GUTTER } from "@/components/native/constants";
import { SectionHeader } from "@/components/native/jetpack-compose/section-header";
import { StreakCard } from "@/features/stats/components/streak-card";
import { chaptersLabel } from "@/features/stats/utils/reading-stats";
import type { ReadingSectionProps } from "./reading-section";

export function ReadingSection({ title, stats }: ReadingSectionProps) {
  const router = useRouter();
  const open = () => router.push("/stats");

  return (
    <Column>
      <SectionHeader title={title} onShowAll={open} />
      <Box modifiers={[padding(GUTTER, 0, GUTTER, 0)]}>
        <StreakCard
          stats={stats}
          caption={`${chaptersLabel(stats.thisWeek)} this week`}
          onPress={open}
        />
      </Box>
    </Column>
  );
}
