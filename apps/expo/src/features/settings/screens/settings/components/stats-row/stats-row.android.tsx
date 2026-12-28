import { Row } from "@expo/ui/jetpack-compose";
import { useRouter } from "expo-router";
import { SegmentedListItem } from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { LeadingIcon } from "@/features/settings/components/leading-icon";
import { DESCRIPTIONS } from "@/features/settings/constants";
import { useRowProps } from "@/features/settings/hooks/use-row-props";
import { useReadingStats } from "@/features/stats/hooks/use-reading-stats";
import { streakLabel } from "@/features/stats/utils/reading-stats";
import type { StatsRowProps } from "./stats-row";

export function StatsRow({ index = 0, count = 1 }: StatsRowProps) {
  const router = useRouter();
  const row = useRowProps();
  const stats = useReadingStats();

  return (
    <SegmentedListItem
      index={index}
      count={count}
      {...row}
      onPress={() => router.push("/stats")}
    >
      <SegmentedListItem.Leading>
        <LeadingIcon name={Icons.stats} />
      </SegmentedListItem.Leading>
      <Text>Stats</Text>
      <SegmentedListItem.Supporting>
        <Text style={{ typography: "bodyMedium" }}>{DESCRIPTIONS.stats}</Text>
      </SegmentedListItem.Supporting>
      {/* Kept mounted: a Compose slot added after mount doesn't show. */}
      <SegmentedListItem.Trailing>
        <Row verticalAlignment="center">
          <Text>{stats ? streakLabel(stats.streak) : ""}</Text>
          <Icon name={Icons.chevronRight} color="inherit" />
        </Row>
      </SegmentedListItem.Trailing>
    </SegmentedListItem>
  );
}
