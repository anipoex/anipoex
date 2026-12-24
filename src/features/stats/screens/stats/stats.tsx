import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { Badge } from "panelui-web/badge";
import { BarChart } from "panelui-web/bar-chart";
import { Frame } from "panelui-web/frame";
import { Kpi } from "panelui-web/kpi";
import { Tabs } from "panelui-web/tabs";
import type { ReactNode } from "react";
import { View } from "react-native";
import { EmptyState } from "@/components/blocks/empty-state";
import { EndAction } from "@/components/blocks/end-action";
import { LoadingState } from "@/components/blocks/loading-state";
import { Icon, type IconName, Icons } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { mangaHref, mangaKey } from "@/features/manga/utils/manga-key";
import { SettingsPage } from "@/features/settings/components/settings-page";
import type { Delta, Period } from "../../utils/period";
import { chaptersLabel } from "../../utils/reading-stats";
import { type RecentRow, useRecent } from "./hooks/use-recent";
import { type StatsData, usePeriod, useStats } from "./hooks/use-stats";
import type { StatusTone } from "./utils";

const PERIODS = [
  ["week", "Week"],
  ["month", "Month"],
] as const;

// Literal classes, as Tailwind finds them in the source
const FITS = {
  11: { long: "@max-[11rem]:hidden", short: "hidden @max-[11rem]:flex" },
  20: { long: "@max-[20rem]:hidden", short: "hidden @max-[20rem]:flex" },
};

// The success and destructive tints alone read 2.2:1 and 3.1:1 in light mode
const TREND_TEXT = {
  up: "text-[color-mix(in_oklab,var(--color-success)_55%,var(--color-foreground))]!",
  down: "text-[color-mix(in_oklab,var(--color-destructive)_55%,var(--color-foreground))]!",
  flat: undefined,
};

const BADGES: Record<
  StatusTone,
  { variant: "info" | "success" | "warning" | "secondary"; className?: string }
> = {
  primary: { variant: "info", className: "[--badge-color:var(--primary)]" },
  success: { variant: "success" },
  warning: { variant: "warning" },
  info: { variant: "info" },
  muted: { variant: "secondary" },
};

/** The period, four KPIs, chapters now against before, genres and the recent list. */
export function Stats() {
  const data = useStats();
  const { reading, failed, retry, openAniList } = data;

  return (
    <SettingsPage title="Stats" large>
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
        <>
          <PeriodRow data={data} />
          <Kpis data={data} />
          <View className="gap-4 md:grid md:grid-cols-5">
            <Chapters data={data} />
            <Genres data={data} />
          </View>
          <Recent />
          {openAniList && (
            <EndAction label="Full stats on AniList" onPress={openAniList} />
          )}
        </>
      )}
    </SettingsPage>
  );
}

function PeriodRow({ data }: { data: StatsData }) {
  const { stats, period, setPeriod } = usePeriod(data);
  return (
    <View className="flex-row flex-wrap items-center justify-between gap-3">
      <Typography type="body-sm" muted>
        {stats?.range ?? ""}
      </Typography>
      <Tabs
        value={period}
        onValueChange={(value) => setPeriod(value as Period)}
      >
        <Tabs.List aria-label="Period">
          {PERIODS.map(([value, label]) => (
            <Tabs.Trigger key={value} value={value}>
              {label}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
      </Tabs>
    </View>
  );
}

/** A header that keeps one row: `short` takes the action's place when it can't. */
function Header({
  title,
  long,
  short,
  fit,
}: {
  title: string;
  long: ReactNode;
  short: ReactNode;
  /** The room the title and `long` need, in rem, so it grows with the text. */
  fit: keyof typeof FITS;
}) {
  return (
    <Frame.Header className="@container">
      {/* Past its short action too (1.5× text at 360 px), it truncates */}
      <Frame.Title className="truncate">{title}</Frame.Title>
      {/* One row: with no description the action spanned an empty second */}
      <Frame.Action className={cn("row-span-1", FITS[fit].long)}>
        {long}
      </Frame.Action>
      <Frame.Action className={cn("row-span-1", FITS[fit].short)}>
        {short}
      </Frame.Action>
    </Frame.Header>
  );
}

function Kpis({ data }: { data: StatsData }) {
  const { stats } = usePeriod(data);
  const { streak, reading, failed, retry } = data;
  if (!stats || !streak || !reading)
    return (
      <Frame variant="band">
        <Frame.Panel className="p-4">
          {failed ? (
            <EmptyState
              compact
              title="Couldn't load your reading"
              actions={[{ label: "Try again", onPress: retry }]}
            />
          ) : (
            <LoadingState />
          )}
        </Frame.Panel>
      </Frame>
    );
  const { chapters, daysRead, finished, days } = stats;

  // Pairs of cards side by side, then the pairs: 4 across, 2×2, or one a row
  return (
    <View className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] gap-3">
      <View className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-3">
        <KpiCard
          icon={Icons.cover}
          title="Chapters"
          value={chapters.value.toLocaleString()}
          delta={chapters.delta}
          spoken={chaptersLabel(chapters.value)}
          chart={<Spark data={days.map((d) => d.chapters)} />}
        />
        <KpiCard
          icon={Icons.calendar}
          title="Days read"
          value={String(daysRead.value)}
          unit={`/${daysRead.of}`}
          delta={daysRead.delta}
          spoken={`${daysRead.value} of ${daysRead.of} days`}
          chart={<Strip days={days.map((d) => d.read)} />}
        />
      </View>
      <View className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-3">
        <KpiCard
          icon={Icons.streak}
          title="Streak"
          value={String(streak.count)}
          unit={streak.count === 1 ? "day" : "days"}
          badge={streak.best}
          spoken={streak.spoken}
          chart={<Strip days={reading.days} />}
        />
        <KpiCard
          icon={Icons.finished}
          title="Finished"
          value={String(finished.value)}
          delta={finished.delta}
          spoken={`${finished.value} finished`}
          chart={<Spark data={days.map((d) => d.finished)} color="success" />}
        />
      </View>
    </View>
  );
}

function KpiCard({
  icon,
  title,
  value,
  unit,
  delta,
  badge,
  spoken,
  chart,
}: {
  icon: IconName;
  title: string;
  value: string;
  unit?: string;
  delta?: Delta;
  badge?: string;
  spoken: string;
  chart: ReactNode;
}) {
  return (
    <Frame
      variant="band"
      role="group"
      aria-label={`${title}: ${spoken}${delta ? `, ${delta.spoken}` : ""}`}
    >
      {/* The group's label already says the title */}
      <Frame.Header aria-hidden>
        <Frame.Title className="text-muted-foreground flex flex-row items-center gap-1.5 font-normal">
          <Icon name={icon} size={14} inline />
          {title}
        </Frame.Title>
      </Frame.Header>
      {/* No `surface`: the frame's panel is the card */}
      <Frame.Panel className="p-3" aria-hidden>
        <Kpi>
          <Kpi.Content className="flex-wrap items-center gap-2">
            <View className="flex-row items-baseline gap-1">
              <Kpi.Value className="text-3xl">{value}</Kpi.Value>
              {unit && (
                <Typography type="body-xs" muted>
                  {unit}
                </Typography>
              )}
            </View>
            {delta ? (
              <Kpi.Trend
                value={delta.value}
                variant="badge"
                format={() => delta.text}
                className={TREND_TEXT[delta.trend]}
              />
            ) : (
              badge && <Badge variant="secondary">{badge}</Badge>
            )}
          </Kpi.Content>
          {chart}
        </Kpi>
      </Frame.Panel>
    </Frame>
  );
}

/** Mini area of the period, or nothing over an empty one: no line on 0. */
function Spark({ data, color }: { data: number[]; color?: "success" }) {
  if (!data.some(Boolean)) return <View className="h-8.5" />;
  return <Kpi.Chart data={data} color={color} filled height={34} aria-hidden />;
}

/** A cell per day: read in primary, not read faint. */
function Strip({ days }: { days: boolean[] }) {
  return (
    <View
      className={cn(
        "h-8.5 flex-row items-center",
        days.length > 14 ? "gap-px" : "gap-1",
      )}
    >
      {days.map((read, i) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: the index is the day
          key={i}
          className={cn(
            "h-5 flex-1 rounded-sm",
            read ? "bg-primary" : "bg-primary/15",
          )}
        />
      ))}
    </View>
  );
}

function Chapters({ data }: { data: StatsData }) {
  const { stats, legend } = usePeriod(data);
  const { failed, retry } = data;
  const legendOf = (now: string, before: string) => (
    <View className="flex-row gap-3" aria-hidden>
      {(
        [
          ["bg-primary", now],
          ["bg-primary/40", before],
        ] as const
      ).map(([color, label]) => (
        <View key={label} className="flex-row items-center gap-1.5">
          <View className={cn("size-2 rounded-full", color)} />
          <Typography type="body-xs" muted>
            {label}
          </Typography>
        </View>
      ))}
    </View>
  );

  return (
    <Frame variant="band" className="md:col-span-3">
      <Header
        title="Chapters"
        fit={20}
        long={legendOf(legend.now, legend.before)}
        short={legendOf("Now", "Before")}
      />
      <Frame.Panel className="p-4">
        {!stats && failed ? (
          <EmptyState
            compact
            title="Couldn't load your reading"
            actions={[{ label: "Try again", onPress: retry }]}
          />
        ) : (
          <View className="[--chart-1:color-mix(in_srgb,var(--primary)_40%,transparent)]">
            <BarChart
              data={stats?.groups ?? []}
              xDataKey="label"
              yDomain={stats?.axis.domain}
              status={stats ? "ready" : "loading"}
              aspectRatio={2}
              cornerRadius={4}
              label={stats?.summary ?? "Chapters"}
              labelForDatum={(row) => String(row.spoken)}
            >
              <BarChart.Skeleton bars={7} />
              <BarChart.Bar dataKey="before" color="chart-1" />
              <BarChart.Bar dataKey="now" color="primary" />
              <BarChart.XAxis />
              <BarChart.YAxis ticks={stats?.axis.ticks} />
              <BarChart.Tooltip
                labels={{ now: legend.now, before: legend.before }}
                formatX={(row) => String(row.name)}
                formatValue={(value) => chaptersLabel(value)}
              />
            </BarChart>
          </View>
        )}
      </Frame.Panel>
    </Frame>
  );
}

function Genres({
  data: { genres, genresTotal, failed, retry },
}: {
  data: StatsData;
}) {
  const top = genres?.[0]?.chapters || 1;

  return (
    <Frame variant="band" className="md:col-span-2">
      <Header title="Top genres" long="All time" short="All" fit={11} />
      <Frame.Panel className="gap-4 p-4">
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
          genres.map(({ genre, chapters }) => {
            const share = genresTotal
              ? `${Math.round((chapters / genresTotal) * 100)}% of chapters`
              : undefined;
            return (
              <View
                key={genre}
                role="group"
                aria-label={`${genre}: ${chaptersLabel(chapters)}${share ? `, ${share}` : ""}`}
                className="gap-1.5"
              >
                <View
                  className="flex-row items-baseline justify-between gap-3"
                  aria-hidden
                >
                  <Typography
                    type="small"
                    className="min-w-0 shrink"
                    numberOfLines={1}
                  >
                    {genre}
                  </Typography>
                  <Typography type="body-xs" muted>
                    {`${chapters.toLocaleString()} ch`}
                  </Typography>
                </View>
                <View aria-hidden>
                  <Progress value={chapters} maxValue={top} size="sm" />
                </View>
                {share && (
                  <Typography type="body-xs" muted aria-hidden>
                    {share}
                  </Typography>
                )}
              </View>
            );
          })
        )}
      </Frame.Panel>
    </Frame>
  );
}

function Recent() {
  const { rows, failed, retry } = useRecent();
  if (rows && !rows.length) return null;

  return (
    <Frame variant="band">
      <Frame.Header>
        <Frame.Title>Recently updated</Frame.Title>
      </Frame.Header>
      {/* Past 18rem the pill goes under the title, which keeps its room */}
      <Frame.Panel className="@container">
        {!rows ? (
          failed ? (
            <EmptyState
              compact
              title="Couldn't load your list"
              actions={[{ label: "Try again", onPress: retry }]}
            />
          ) : (
            <LoadingState />
          )
        ) : (
          rows.map((row) => <RecentItem key={row.id} row={row} />)
        )}
      </Frame.Panel>
    </Frame>
  );
}

function RecentItem({ row }: { row: RecentRow }) {
  const router = useRouter();
  const badge = BADGES[row.tone];
  const pill = (
    <Badge variant={badge.variant} className={badge.className}>
      {row.status}
    </Badge>
  );

  return (
    <Frame.Row
      aria-label={row.spoken}
      onClick={() => router.push(mangaHref(mangaKey("anilist", row.id)))}
    >
      <Frame.Media>
        <Image
          source={row.cover}
          contentFit="cover"
          className="aspect-2/3 w-10 rounded-sm"
          style={{ backgroundColor: row.color }}
        />
      </Frame.Media>
      <Frame.Content>
        <Frame.Title as="p">{row.title}</Frame.Title>
        <Frame.Description>{row.detail}</Frame.Description>
        <View className="mt-1 hidden @max-[18rem]:flex">{pill}</View>
      </Frame.Content>
      <Frame.Actions className="@max-[18rem]:hidden">{pill}</Frame.Actions>
    </Frame.Row>
  );
}
