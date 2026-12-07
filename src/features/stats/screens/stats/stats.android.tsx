import { Box, Column, Row } from "@expo/ui/jetpack-compose";
import {
  background,
  clip,
  fillMaxWidth,
  height,
  padding,
  Shapes,
  semantics,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { BarChart } from "panelui-native/components/bar-chart";
import { useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { EmptyState } from "@/components/blocks/empty-state";
import { EndAction } from "@/components/blocks/end-action";
import { LoadingState } from "@/components/blocks/loading-state";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { heading } from "@/components/native/jetpack-compose/heading";
import { SegmentedListItem } from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { RNHostView } from "@/components/ui/host";
import { Icons } from "@/components/ui/icon";
import { Label } from "@/features/settings/components/label";
import { SettingsPage } from "@/features/settings/components/settings-page";
import { useRowProps } from "@/features/settings/hooks/use-row-props";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { StreakCard } from "../../components/streak-card";
import { chaptersLabel } from "../../utils/reading-stats";
import { StreakHeatmap } from "./components/streak-heatmap";
import { MAX_AXIS_SCALE } from "./components/streak-heatmap/constants";
import { type StatsData, useStats } from "./hooks/use-stats";

const CHART = 180;
/** labelSmall's size, capped as panelui's chart axes cap theirs. */
const LABEL_SIZE = 11;

export function Stats() {
  const data = useStats();
  const row = useRowProps();
  const m3 = useThemeM3Colors();
  const { reading, genres, failed, retry, openAniList } = data;

  return (
    <SettingsPage title="Stats">
      {!reading ? (
        <Box modifiers={[fillMaxWidth(), height(320)]}>
          {failed ? (
            <EmptyState
              title="Couldn't load your stats"
              actions={[{ label: "Try again", onPress: retry }]}
            />
          ) : (
            <LoadingState />
          )}
        </Box>
      ) : (
        <>
          <Column verticalArrangement={{ spacedBy: 16 }}>
            <StreakCard
              stats={reading}
              dates
              chart={
                data.calendar && {
                  view: (
                    <RNHostView matchContents>
                      <StreakHeatmap days={data.calendar.days} />
                    </RNHostView>
                  ),
                  label: data.calendar.label,
                }
              }
            />
            <Weeks data={data} />
            <Column>
              <Label>Top genres</Label>
              {!genres ? (
                <Box
                  modifiers={[
                    fillMaxWidth(),
                    height(120),
                    ...(failed
                      ? []
                      : [semantics({ contentDescription: "Loading genres" })]),
                  ]}
                >
                  {failed ? (
                    <EmptyState
                      compact
                      title="Couldn't load your genres"
                      actions={[{ label: "Try again", onPress: retry }]}
                    />
                  ) : (
                    <LoadingState />
                  )}
                </Box>
              ) : !genres.length ? (
                <Text
                  color={m3.onSurfaceVariant}
                  modifiers={[padding(24, 8, 24, 8)]}
                >
                  No chapters read yet
                </Text>
              ) : (
                <Column verticalArrangement={{ spacedBy: 2 }}>
                  {genres.map(({ genre, chapters }, i) => (
                    <SegmentedListItem
                      key={genre}
                      index={i}
                      count={genres.length}
                      {...row}
                      accessibilityLabel={`${genre}: ${chaptersLabel(chapters)}`}
                    >
                      <Text>{genre}</Text>
                      <SegmentedListItem.Trailing>
                        <Text
                          style={{ typography: "labelLarge" }}
                          modifiers={[clearAndSetSemantics()]}
                        >
                          {`${chapters.toLocaleString()} ch`}
                        </Text>
                      </SegmentedListItem.Trailing>
                    </SegmentedListItem>
                  ))}
                </Column>
              )}
            </Column>
          </Column>
          {openAniList && (
            <EndAction
              label="Full stats on AniList"
              icon={Icons.openExternal}
              onPress={openAniList}
            />
          )}
        </>
      )}
    </SettingsPage>
  );
}

function Weeks({
  data: { weeks, weeksSummary, reading, failed, retry },
}: {
  data: StatsData;
}) {
  const m3 = useThemeM3Colors();
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  // Past 115% "Oct 19" ran into "26": only month starts are left
  const crowded = fontScale > 1.15;
  const labelSize =
    (LABEL_SIZE * Math.min(fontScale, MAX_AXIS_SCALE)) / fontScale;
  const thisWeek = `${(reading?.thisWeek ?? 0).toLocaleString()} this week`;

  return (
    <Column
      verticalArrangement={{ spacedBy: 16 }}
      modifiers={[
        fillMaxWidth(),
        clip(Shapes.RoundedCorner(24)),
        background(m3.surfaceContainer),
        padding(16, 16, 16, 16),
      ]}
    >
      <Row verticalAlignment="center">
        <Text
          style={{ typography: "titleMedium" }}
          modifiers={[weight(1), heading()]}
        >
          Chapters per week
        </Text>
        {/* The chart speaks here: TalkBack read a node below the heading first */}
        <Text
          style={{ typography: "labelLarge" }}
          color={m3.onSurfaceVariant}
          modifiers={
            weeks
              ? [
                  semantics({
                    contentDescription: `${thisWeek}. ${weeksSummary}. ${weeks.map((w) => w.spoken).join(", ")}`,
                  }),
                ]
              : []
          }
        >
          {thisWeek}
        </Text>
      </Row>
      {weeks ? (
        <Column verticalArrangement={{ spacedBy: 6 }}>
          <RNHostView
            modifiers={[fillMaxWidth(), height(CHART), clearAndSetSemantics()]}
          >
            <View
              className="flex-1"
              importantForAccessibility="no-hide-descendants"
              onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
            >
              {width > 0 && (
                <BarChart
                  accessible={false}
                  compact
                  data={weeks.map(({ label, chapters, current }) => ({
                    label,
                    past: current ? null : chapters,
                    now: current ? chapters : null,
                  }))}
                  xDataKey="label"
                  stacked
                  // Its own range starts at 0–1 until the bars register, so
                  // every bar flashed tall and shrank for 200 ms
                  yDomain={[
                    0,
                    Math.max(1, ...weeks.map((w) => w.chapters)) * 1.1,
                  ]}
                  aspectRatio={width / CHART}
                  cornerRadius={6}
                >
                  <BarChart.Bar dataKey="past" color={m3.primaryContainer} />
                  <BarChart.Bar dataKey="now" color={m3.primary} />
                </BarChart>
              )}
            </View>
          </RNHostView>
          {/* Compose labels run past their band: the chart's axis cut "Oct 19" */}
          <Row modifiers={[fillMaxWidth(), clearAndSetSemantics()]}>
            {weeks.map((week) => (
              <Box
                key={week.label}
                contentAlignment="center"
                modifiers={[weight(1)]}
              >
                <Text
                  style={{ typography: "labelSmall", fontSize: labelSize }}
                  color={m3.onSurfaceVariant}
                  softWrap={false}
                  overflow="visible"
                >
                  {week.current
                    ? "Now"
                    : crowded && /^\d+$/.test(week.label)
                      ? ""
                      : week.label}
                </Text>
              </Box>
            ))}
          </Row>
        </Column>
      ) : (
        <Box modifiers={[fillMaxWidth(), height(CHART)]}>
          {failed ? (
            <EmptyState
              compact
              title="Couldn't load the last 8 weeks"
              actions={[{ label: "Try again", onPress: retry }]}
            />
          ) : (
            <LoadingState />
          )}
        </Box>
      )}
    </Column>
  );
}
