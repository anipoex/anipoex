import { Stack } from "expo-router";
import { Typography } from "panelui-native/components/typography";
import { BarChart } from "panelui-web/bar-chart";
import { Frame } from "panelui-web/frame";
import { useState } from "react";
import { View } from "react-native";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { Toolbar } from "@/components/layout/toolbar";
import { Progress } from "@/components/ui/progress";
import { SettingsPage } from "@/features/settings/components/settings-page";
import { StreakCard } from "../../components/streak-card";
import { chaptersLabel } from "../../utils/reading-stats";
import { StreakHeatmap } from "./components/streak-heatmap";
import { type StatsData, useStats } from "./hooks/use-stats";

const MAX_CHART = 280;

/** Streak, chapters per week and top genres; two columns from md. */
export function Stats() {
  const data = useStats();
  const { reading, failed, retry, openAniList } = data;

  return (
    <SettingsPage title="Stats" large>
      {openAniList && (
        <Toolbar>
          <Stack.Toolbar placement="right">
            <Stack.Toolbar.Button onPress={openAniList}>
              Full stats on AniList
            </Stack.Toolbar.Button>
          </Stack.Toolbar>
        </Toolbar>
      )}
      {!reading ? (
        failed ? (
          <EmptyState
            title="Couldn't load your stats"
            actions={[{ label: "Try again", onPress: retry }]}
          />
        ) : (
          <LoadingState />
        )
      ) : (
        <View className="gap-4 md:grid md:grid-cols-2 md:items-start">
          <Frame>
            <Frame.Panel>
              <StreakCard
                stats={reading}
                dates
                chart={
                  data.calendar && {
                    view: <StreakHeatmap days={data.calendar.days} />,
                    label: data.calendar.label,
                  }
                }
              />
            </Frame.Panel>
          </Frame>
          <Genres data={data} />
          <Weeks data={data} />
        </View>
      )}
    </SettingsPage>
  );
}

function Weeks({
  data: { weeks, weeksSummary, reading, failed, retry },
}: {
  data: StatsData;
}) {
  const [width, setWidth] = useState(0);

  return (
    <Frame className="md:col-span-2">
      <Frame.Header>
        <Frame.Title>Chapters per week</Frame.Title>
        {reading && (
          <Frame.Description>{`${chaptersLabel(reading.thisWeek)} this week`}</Frame.Description>
        )}
      </Frame.Header>
      <Frame.Panel className="p-4">
        {!weeks && failed ? (
          <EmptyState
            compact
            title="Couldn't load the last 8 weeks"
            actions={[{ label: "Try again", onPress: retry }]}
          />
        ) : (
          // Past weeks in primary at 45%, as the design draws them
          <View
            className="[--chart-1:color-mix(in_srgb,var(--primary)_45%,transparent)]"
            onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          >
            <BarChart
              data={(weeks ?? []).map(
                ({ label, chapters, current, spoken }) => ({
                  label,
                  past: current ? null : chapters,
                  now: current ? chapters : null,
                  spoken,
                }),
              )}
              xDataKey="label"
              status={weeks ? "ready" : "loading"}
              stacked
              // Capped, so a wide window doesn't push the page past the fold
              aspectRatio={Math.max(3, width / MAX_CHART)}
              cornerRadius={6}
              label={weeksSummary ?? "Chapters per week"}
              labelForDatum={(row) => String(row.spoken)}
            >
              <BarChart.Skeleton bars={8} />
              <BarChart.Bar dataKey="past" color="chart-1" />
              <BarChart.Bar dataKey="now" color="primary" />
              <BarChart.XAxis />
              <BarChart.Tooltip
                labels={{ past: "Chapters", now: "Chapters" }}
                formatValue={(value) => chaptersLabel(value)}
              />
            </BarChart>
          </View>
        )}
      </Frame.Panel>
    </Frame>
  );
}

function Genres({ data: { genres, failed, retry } }: { data: StatsData }) {
  const top = genres?.[0]?.chapters || 1;

  return (
    <Frame>
      <Frame.Header>
        <Frame.Title>Top genres</Frame.Title>
        <Frame.Description>By chapters read, all time</Frame.Description>
      </Frame.Header>
      <Frame.Panel className="gap-3 p-4">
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
          <Typography type="body-sm" muted>
            No chapters read yet
          </Typography>
        ) : (
          genres.map(({ genre, chapters }) => (
            <View
              key={genre}
              role="group"
              aria-label={`${genre}: ${chaptersLabel(chapters)}`}
              className="flex-row items-center gap-3"
            >
              <Typography type="small" className="w-28" numberOfLines={1}>
                {genre}
              </Typography>
              <View className="flex-1">
                <Progress value={chapters} maxValue={top} size="sm" />
              </View>
              <Typography type="body-xs" muted className="w-14 text-end">
                {chapters.toLocaleString()}
              </Typography>
            </View>
          ))
        )}
      </Frame.Panel>
    </Frame>
  );
}
