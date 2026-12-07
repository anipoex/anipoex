import {
  Button,
  Chart,
  HStack,
  Section,
  Spacer,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityElement,
  accessibilityLabel,
  foregroundStyle,
  frame,
} from "@expo/ui/swift-ui/modifiers";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
import { Text } from "@/components/native/swift-ui/text";
import { RNHostView } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { SettingsPage } from "@/features/settings/components/settings-page";
import { useThemeColor } from "@/hooks/use-theme-color";
import { StreakCard } from "../../components/streak-card";
import { chaptersLabel } from "../../utils/reading-stats";
import { StreakHeatmap } from "./components/streak-heatmap";
import { useStats } from "./hooks/use-stats";

export function Stats() {
  const primary = useThemeColor("primary");
  const {
    reading,
    weeks,
    weeksSummary,
    calendar,
    genres,
    failed,
    retry,
    openAniList,
  } = useStats();
  const top = genres?.[0]?.chapters || 1;

  if (!reading)
    return (
      <SettingsPage title="Stats" large>
        <Section>
          {failed ? (
            <EmptyState
              title="Couldn't load your stats"
              actions={[{ label: "Try again", onPress: retry }]}
            />
          ) : (
            <LoadingState />
          )}
        </Section>
      </SettingsPage>
    );

  return (
    <SettingsPage title="Stats" large>
      <Section>
        <StreakCard
          stats={reading}
          dates
          chart={
            calendar && {
              view: (
                <RNHostView matchContents>
                  <StreakHeatmap days={calendar.days} />
                </RNHostView>
              ),
              label: calendar.label,
            }
          }
        />
      </Section>
      <Section>
        <VStack alignment="leading" spacing={12}>
          <HStack>
            <Text textStyle="headline">Chapters per week</Text>
            <Spacer />
            <Text modifiers={[foregroundStyle("secondary")]}>
              {`${reading.thisWeek.toLocaleString()} this week`}
            </Text>
          </HStack>
          {weeks ? (
            <Chart
              type="bar"
              barStyle={{ cornerRadius: 4 }}
              data={weeks.map((week, i) => ({
                x: i === weeks.length - 1 ? "Now" : week.label,
                y: week.chapters,
                // Theme primaries are #rrggbb: past weeks at 45%
                color: i === weeks.length - 1 ? primary : `${primary}73`,
              }))}
              modifiers={[
                frame({ height: 180 }),
                accessibilityElement("ignore"),
                accessibilityLabel(
                  `${weeksSummary}. ${weeks.map((w) => w.spoken).join(", ")}`,
                ),
              ]}
            />
          ) : failed ? (
            <EmptyState
              compact
              title="Couldn't load the last 8 weeks"
              actions={[{ label: "Try again", onPress: retry }]}
            />
          ) : (
            <LoadingState />
          )}
        </VStack>
      </Section>
      <Section
        title="Top genres"
        footer={<Text>By chapters read, all time</Text>}
      >
        {!genres ? (
          failed ? (
            <EmptyState
              compact
              title="Couldn't load your genres"
              actions={[{ label: "Try again", onPress: retry }]}
            />
          ) : (
            <LoadingState />
          )
        ) : !genres.length ? (
          <Text modifiers={[foregroundStyle("secondary")]}>
            No chapters read yet
          </Text>
        ) : (
          genres.map(({ genre, chapters }) => (
            <HStack
              key={genre}
              spacing={12}
              modifiers={[
                accessibilityElement("ignore"),
                accessibilityLabel(`${genre}: ${chaptersLabel(chapters)}`),
              ]}
            >
              <Text modifiers={[frame({ width: 96, alignment: "leading" })]}>
                {genre}
              </Text>
              <Progress value={chapters} maxValue={top} size="sm" />
              <Text
                modifiers={[
                  foregroundStyle("secondary"),
                  frame({ minWidth: 48, alignment: "trailing" }),
                ]}
              >
                {chapters.toLocaleString()}
              </Text>
            </HStack>
          ))
        )}
      </Section>
      {openAniList && (
        <Section>
          <Button onPress={openAniList}>
            <HStack modifiers={ROW_FILL}>
              <Text modifiers={[foregroundStyle(primary)]}>
                Full stats on AniList
              </Text>
              <Spacer />
              <Icon name={Icons.openExternal} size={15} color={primary} />
            </HStack>
          </Button>
        </Section>
      )}
    </SettingsPage>
  );
}
