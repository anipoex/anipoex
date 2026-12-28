import { useRouter } from "expo-router";
import { Typography } from "panelui-native/components/typography";
import { Frame } from "panelui-web/frame";
import { DESCRIPTIONS } from "@/features/settings/constants";
import { useReadingStats } from "@/features/stats/hooks/use-reading-stats";
import { streakLabel } from "@/features/stats/utils/reading-stats";

export interface StatsRowProps {
  /**
   * Its place in the section, for its corners.
   * @platform android
   */
  index?: number;
  /** @platform android */
  count?: number;
}

/** Shown below md only, as the whole index is: from md the rail has Stats. */
export function StatsRow(_: StatsRowProps) {
  const router = useRouter();
  const stats = useReadingStats();

  return (
    <Frame.Row chevron onClick={() => router.push("/stats")}>
      <Frame.Content>
        <Frame.Title as="p">Stats</Frame.Title>
        <Frame.Description>{DESCRIPTIONS.stats}</Frame.Description>
      </Frame.Content>
      {stats && (
        <Frame.Actions>
          <Typography type="body-sm" muted>
            {streakLabel(stats.streak)}
          </Typography>
        </Frame.Actions>
      )}
    </Frame.Row>
  );
}
