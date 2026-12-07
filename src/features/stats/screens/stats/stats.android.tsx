import { Box, Column, Row, Spacer } from "@expo/ui/jetpack-compose";
import {
  align,
  background,
  clip,
  fillMaxWidth,
  height,
  padding,
  Shapes,
  semantics,
  size,
  weight,
  width,
} from "@expo/ui/jetpack-compose/modifiers";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { useWindowDimensions } from "react-native";
import { EmptyState } from "@/components/blocks/empty-state";
import { EndAction } from "@/components/blocks/end-action";
import { LoadingState } from "@/components/blocks/loading-state";
import { GUTTER } from "@/components/native/constants";
import { ButtonGroup } from "@/components/native/jetpack-compose/button-group";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { heading } from "@/components/native/jetpack-compose/heading";
import { Image } from "@/components/native/jetpack-compose/image";
import {
  SEGMENTED_GAP,
  SegmentedListItem,
} from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, type IconName, Icons } from "@/components/ui/icon";
import { SettingsPage } from "@/features/settings/components/settings-page";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import type { Delta, Period, PeriodStats } from "../../utils/period";
import { chaptersLabel } from "../../utils/reading-stats";
import { type RecentRow, useRecent } from "./hooks/use-recent";
import { type StatsData, usePeriod, useStats } from "./hooks/use-stats";
import type { StatusTone } from "./utils";

const CHART = 150;
const SPARK = 28;
const ARROWS = { up: "▲ ", down: "▼ ", flat: "" };
const PERIODS: [Period, string][] = [
  ["week", "Week"],
  ["month", "Month"],
];

type M3 = ReturnType<typeof useThemeM3Colors>;

/** M3 colors are #rrggbbaa: a new alpha byte makes a wash of one. */
const wash = (color: string, alpha: string) => `${color.slice(0, 7)}${alpha}`;
/** The period before, as on iOS and web: primaryContainer read 1.1:1. */
const BEFORE = "47";

/**
 * Tones M3 lacks, each the primary of a scheme seeded from the theme's own
 * color, so it fits the light or dark surface.
 */
function useTones() {
  return {
    success: useThemeM3Colors("success").primary,
    warning: useThemeM3Colors("warning").primary,
    info: useThemeM3Colors("info").primary,
  };
}

/**
 * Semantics of the node alone: its children cleared, so it's a leaf TalkBack
 * reaches in reading order (a parent label skipped the order).
 */
const described = (contentDescription: string) => [
  semantics({ contentDescription }),
  clearAndSetSemantics(),
];

/** A font scale of 1.3 or more: one KPI a row, short header actions. */
function useCompact() {
  const { fontScale, width } = useWindowDimensions();
  return fontScale >= 1.3 || width < 340;
}

const cardModifiers = (m3: M3) => [
  fillMaxWidth(),
  clip(Shapes.RoundedCorner(24)),
  background(m3.surfaceContainer),
  padding(16, 16, 16, 16),
];

export function Stats() {
  const data = useStats();
  const { reading, failed, retry, openAniList } = data;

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
            <PeriodSection data={data} />
            <Chapters data={data} />
            <Genres data={data} />
            <Recent />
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

/** The range, the period picker and the KPIs it changes. */
function PeriodSection({ data }: { data: StatsData }) {
  const m3 = useThemeM3Colors();
  const { stats, period, setPeriod } = usePeriod(data);
  const { failed, retry } = data;
  return (
    <Column verticalArrangement={{ spacedBy: 16 }}>
      <Column verticalArrangement={{ spacedBy: 12 }}>
        <Text style={{ typography: "bodyMedium" }} color={m3.onSurfaceVariant}>
          {stats?.range ?? " "}
        </Text>
        <ButtonGroup
          options={PERIODS.map(([, label]) => label)}
          selected={[PERIODS.findIndex(([value]) => value === period)]}
          onChange={(index) => setPeriod(PERIODS[index][0])}
          modifiers={[fillMaxWidth()]}
        />
      </Column>
      {stats ? (
        <Kpis data={data} stats={stats} />
      ) : (
        <Box modifiers={[fillMaxWidth(), height(200)]}>
          {failed ? (
            <EmptyState
              compact
              title="Couldn't load your reading"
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

/**
 * A card's title row: the title, then a note that may shorten. `label` reads
 * the note with the title, so it isn't a stop of its own.
 */
function CardHeader({
  title,
  action,
  label,
}: {
  title: string;
  action?: ReactNode;
  label?: string;
}) {
  return (
    <Row verticalAlignment="center">
      <Text
        style={{ typography: "titleMedium" }}
        maxLines={1}
        overflow="ellipsis"
        modifiers={[
          weight(1),
          heading(),
          ...(label ? [semantics({ contentDescription: label })] : []),
        ]}
      >
        {title}
      </Text>
      {action}
    </Row>
  );
}

function Kpis({
  data: { streak, reading },
  stats,
}: {
  data: StatsData;
  stats: PeriodStats;
}) {
  const compact = useCompact();
  const m3 = useThemeM3Colors();
  const { success } = useTones();
  if (!streak || !reading) return null;
  const { chapters, daysRead, finished, days } = stats;

  const cards = [
    <KpiCard
      key="chapters"
      up={success}
      icon={Icons.cover}
      title="Chapters"
      value={chapters.value.toLocaleString()}
      delta={chapters.delta}
      spoken={chaptersLabel(chapters.value)}
      chart={<Spark values={days.map((d) => d.chapters)} color={m3.primary} />}
    />,
    <KpiCard
      key="days"
      up={success}
      icon={Icons.calendar}
      title="Days read"
      value={String(daysRead.value)}
      unit={`/${daysRead.of}`}
      delta={daysRead.delta}
      spoken={`${daysRead.value} of ${daysRead.of} days`}
      chart={<Strip days={days.map((d) => d.read)} />}
    />,
    <KpiCard
      key="streak"
      icon={Icons.streak}
      title="Streak"
      value={String(streak.count)}
      unit={streak.count === 1 ? "day" : "days"}
      badge={streak.best}
      spoken={streak.spoken}
      chart={<Strip days={reading.days} />}
    />,
    <KpiCard
      key="finished"
      up={success}
      icon={Icons.finished}
      title="Finished"
      value={String(finished.value)}
      delta={finished.delta}
      spoken={`${finished.value} finished`}
      chart={<Spark values={days.map((d) => d.finished)} color={success} />}
    />,
  ];

  if (compact)
    return <Column verticalArrangement={{ spacedBy: 10 }}>{cards}</Column>;
  return (
    <Column verticalArrangement={{ spacedBy: 10 }}>
      {[cards.slice(0, 2), cards.slice(2)].map((pair) => (
        <Row key={pair[0].key} horizontalArrangement={{ spacedBy: 10 }}>
          {pair.map((card) => (
            <Box key={card.key} modifiers={[weight(1)]}>
              {card}
            </Box>
          ))}
        </Row>
      ))}
    </Column>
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
  up,
}: {
  icon: IconName;
  title: string;
  value: string;
  unit?: string;
  delta?: Delta;
  badge?: string;
  spoken: string;
  chart: ReactNode;
  /** The color of a rise, green as on iOS and web. */
  up?: string;
}) {
  const m3 = useThemeM3Colors();
  const tone = delta
    ? { up: up ?? m3.primary, down: m3.error, flat: m3.onSurfaceVariant }[
        delta.trend
      ]
    : m3.onSurfaceVariant;

  return (
    <Column
      verticalArrangement={{ spacedBy: 8 }}
      modifiers={[
        ...cardModifiers(m3).slice(0, 3),
        padding(14, 14, 14, 14),
        ...described(`${title}: ${spoken}${delta ? `, ${delta.spoken}` : ""}`),
      ]}
    >
      <Row verticalAlignment="center" horizontalArrangement={{ spacedBy: 6 }}>
        <Icon name={icon} size={16} color={m3.onSurfaceVariant} />
        <Text
          style={{ typography: "labelLarge" }}
          color={m3.onSurfaceVariant}
          maxLines={1}
          overflow="ellipsis"
        >
          {title}
        </Text>
      </Row>
      <Row verticalAlignment="center">
        <Text style={{ typography: "headlineMedium" }} maxLines={1}>
          {value}
        </Text>
        {unit ? (
          <Text
            style={{ typography: "labelMedium" }}
            color={m3.onSurfaceVariant}
            modifiers={[padding(3, 8, 0, 0)]}
          >
            {unit}
          </Text>
        ) : null}
        <Spacer modifiers={[weight(1)]} />
        {delta || badge ? (
          <Pill
            text={delta ? `${ARROWS[delta.trend]}${delta.text}` : (badge ?? "")}
            color={tone}
          />
        ) : null}
      </Row>
      {chart}
    </Column>
  );
}

function Pill({ text, color }: { text: string; color: string }) {
  return (
    <Box
      modifiers={[
        clip(Shapes.RoundedCorner(8)),
        background(wash(color, "29")),
        padding(8, 2, 8, 2),
      ]}
    >
      <Text
        style={{ typography: "labelMedium" }}
        color={color}
        softWrap={false}
      >
        {text}
      </Text>
    </Box>
  );
}

/** Mini bars, one a day: the shape of the period, no values. */
function Spark({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(1, ...values);
  return (
    <Row
      verticalAlignment="bottom"
      horizontalArrangement={{ spacedBy: 2 }}
      modifiers={[fillMaxWidth(), height(SPARK)]}
    >
      {values.map((value, i) => (
        <Box
          // biome-ignore lint/suspicious/noArrayIndexKey: the index is the day
          key={i}
          modifiers={[
            weight(1),
            height(Math.max(3, (SPARK * value) / max)),
            clip(Shapes.RoundedCorner(2)),
            background(value ? color : wash(color, "29")),
          ]}
        />
      ))}
    </Row>
  );
}

/** A cell per day: read in primary, not read faint. */
function Strip({ days }: { days: boolean[] }) {
  const m3 = useThemeM3Colors();
  const dense = days.length > 14;
  return (
    <Row
      verticalAlignment="center"
      horizontalArrangement={{ spacedBy: dense ? 1 : 3 }}
      modifiers={[fillMaxWidth(), height(SPARK)]}
    >
      {days.map((read, i) => (
        <Box
          // biome-ignore lint/suspicious/noArrayIndexKey: the index is the day
          key={i}
          modifiers={[
            weight(1),
            height(18),
            clip(Shapes.RoundedCorner(dense ? 2 : 4)),
            background(read ? m3.primary : m3.surfaceContainerHighest),
          ]}
        />
      ))}
    </Row>
  );
}

function Legend({ now, before }: { now: string; before: string }) {
  const m3 = useThemeM3Colors();
  return (
    <Row
      horizontalArrangement={{ spacedBy: 10 }}
      modifiers={[clearAndSetSemantics()]}
    >
      {(
        [
          [m3.primary, now],
          [wash(m3.primary, BEFORE), before],
        ] as const
      ).map(([color, label]) => (
        <Row
          key={label}
          verticalAlignment="center"
          horizontalArrangement={{ spacedBy: 4 }}
        >
          <Box
            modifiers={[size(8, 8), clip(Shapes.Circle), background(color)]}
          />
          <Text
            style={{ typography: "labelMedium" }}
            color={m3.onSurfaceVariant}
            softWrap={false}
          >
            {label}
          </Text>
        </Row>
      ))}
    </Row>
  );
}

function Chapters({ data }: { data: StatsData }) {
  const { stats, legend } = usePeriod(data);
  const { failed, retry } = data;
  const compact = useCompact();
  const m3 = useThemeM3Colors();
  const groups = stats?.groups ?? [];
  const max = Math.max(1, ...groups.flatMap((g) => [g.now, g.before]));
  const bar = groups.length > 4 ? 12 : 22;

  return (
    <Column
      verticalArrangement={{ spacedBy: 14 }}
      modifiers={cardModifiers(m3)}
    >
      <CardHeader
        title="Chapters"
        action={
          compact ? (
            <Legend now="Now" before="Before" />
          ) : (
            <Legend now={legend.now} before={legend.before} />
          )
        }
      />
      {stats ? (
        <Column
          verticalArrangement={{ spacedBy: 4 }}
          modifiers={[
            fillMaxWidth(),
            ...described(
              `${stats.summary}. ${groups.map((g) => g.spoken).join(", ")}`,
            ),
          ]}
        >
          <Scale max={max} />
          <Row verticalAlignment="bottom" modifiers={[fillMaxWidth()]}>
            {groups.map((group) => (
              <Column
                key={group.name}
                horizontalAlignment="center"
                verticalArrangement={{ spacedBy: 6 }}
                modifiers={[weight(1)]}
              >
                <Row
                  verticalAlignment="bottom"
                  horizontalArrangement={{ spacedBy: 3 }}
                  modifiers={[height(CHART)]}
                >
                  {(
                    [
                      [group.before, wash(m3.primary, BEFORE)],
                      [group.now, m3.primary],
                    ] as const
                  ).map(([value, color]) => (
                    <Box
                      key={color}
                      modifiers={[
                        width(bar),
                        height(Math.max(2, (CHART * value) / max)),
                        clip(Shapes.RoundedCorner(4)),
                        background(color),
                      ]}
                    />
                  ))}
                </Row>
                <Text
                  style={{ typography: "labelSmall" }}
                  color={m3.onSurfaceVariant}
                  softWrap={false}
                  overflow="visible"
                >
                  {compact ? group.short : group.label}
                </Text>
              </Column>
            ))}
          </Row>
        </Column>
      ) : (
        <Box modifiers={[fillMaxWidth(), height(CHART)]}>
          {failed ? (
            <EmptyState
              compact
              title="Couldn't load your reading"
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

/** The tallest bar's value on a rule at its height: the chart's one scale. */
function Scale({ max }: { max: number }) {
  const m3 = useThemeM3Colors();
  return (
    <Row
      verticalAlignment="center"
      horizontalArrangement={{ spacedBy: 6 }}
      modifiers={[fillMaxWidth()]}
    >
      <Text
        style={{ typography: "labelSmall" }}
        color={m3.onSurfaceVariant}
        softWrap={false}
      >
        {max.toLocaleString()}
      </Text>
      <Box modifiers={[weight(1), height(1), background(m3.outlineVariant)]} />
    </Row>
  );
}

/** A flat bar, the share of `max`. */
function Bar({ value, max }: { value: number; max: number }) {
  const m3 = useThemeM3Colors();
  return (
    <Box
      modifiers={[
        fillMaxWidth(),
        height(8),
        clip(Shapes.RoundedCorner(4)),
        background(m3.surfaceContainerHighest),
      ]}
    >
      <Box
        modifiers={[
          fillMaxWidth(Math.max(0.01, value / max)),
          height(8),
          clip(Shapes.RoundedCorner(4)),
          background(m3.primary),
        ]}
      />
    </Box>
  );
}

function Genres({
  data: { genres, genresTotal, failed, retry },
}: {
  data: StatsData;
}) {
  const compact = useCompact();
  const m3 = useThemeM3Colors();
  const top = genres?.[0]?.chapters || 1;

  return (
    <Column
      verticalArrangement={{ spacedBy: 14 }}
      modifiers={cardModifiers(m3)}
    >
      <CardHeader
        title="Top genres"
        label="Top genres, all time"
        action={
          <Text
            style={{ typography: "labelLarge" }}
            color={m3.onSurfaceVariant}
            softWrap={false}
            modifiers={[clearAndSetSemantics()]}
          >
            {compact ? "All" : "All time"}
          </Text>
        }
      />
      {!genres ? (
        <Box modifiers={[fillMaxWidth(), height(120)]}>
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
        <Text color={m3.onSurfaceVariant}>No chapters read yet</Text>
      ) : (
        genres.map(({ genre, chapters }) => {
          const share = genresTotal
            ? `${Math.round((chapters / genresTotal) * 100)}% of chapters`
            : undefined;
          return (
            <Column
              key={genre}
              verticalArrangement={{ spacedBy: 6 }}
              modifiers={described(
                `${genre}: ${chaptersLabel(chapters)}${share ? `, ${share}` : ""}`,
              )}
            >
              <Row>
                <Text maxLines={1} overflow="ellipsis" modifiers={[weight(1)]}>
                  {genre}
                </Text>
                <Text
                  style={{ typography: "labelLarge" }}
                  color={m3.onSurfaceVariant}
                >
                  {`${chapters.toLocaleString()} ch`}
                </Text>
              </Row>
              <Bar value={chapters} max={top} />
              {share ? (
                <Text
                  style={{ typography: "bodySmall" }}
                  color={m3.onSurfaceVariant}
                >
                  {share}
                </Text>
              ) : null}
            </Column>
          );
        })
      )}
    </Column>
  );
}

function Recent() {
  const { rows, failed, retry } = useRecent();
  const compact = useCompact();
  const tones = useTones();
  if (rows && !rows.length) return null;

  return (
    <Column verticalArrangement={{ spacedBy: SEGMENTED_GAP }}>
      <Row
        verticalAlignment="center"
        modifiers={[padding(GUTTER / 2, 0, 0, 4)]}
      >
        <Text
          style={{ typography: "titleMedium" }}
          maxLines={1}
          overflow="ellipsis"
          modifiers={[weight(1), heading()]}
        >
          Recently updated
        </Text>
      </Row>
      {!rows ? (
        <Box modifiers={[fillMaxWidth(), height(120)]}>
          {failed ? (
            <EmptyState
              compact
              title="Couldn't load your list"
              actions={[{ label: "Try again", onPress: retry }]}
            />
          ) : (
            <LoadingState />
          )}
        </Box>
      ) : (
        rows.map((row, i) => (
          <RecentItem
            key={row.id}
            row={row}
            index={i}
            count={rows.length}
            compact={compact}
            tones={tones}
          />
        ))
      )}
    </Column>
  );
}

function RecentItem({
  row,
  index,
  count,
  compact,
  tones,
}: {
  row: RecentRow;
  index: number;
  count: number;
  compact: boolean;
  tones: ReturnType<typeof useTones>;
}) {
  const m3 = useThemeM3Colors();
  const color: Record<StatusTone, string> = {
    primary: m3.primary,
    muted: m3.onSurfaceVariant,
    ...tones,
  };
  const pill = <Pill text={row.status} color={color[row.tone]} />;

  return (
    <SegmentedListItem
      index={index}
      count={count}
      colors={{ containerColor: m3.surfaceContainer }}
      accessibilityLabel={row.spoken}
      onPress={() => router.push(`/manga/${row.id}`)}
    >
      <SegmentedListItem.Leading>
        <Box modifiers={[size(38, 54)]}>
          {row.cover ? (
            <Image
              source={{ uri: row.cover }}
              modifiers={[
                size(38, 54),
                clip(Shapes.RoundedCorner(8)),
                align("center"),
              ]}
            />
          ) : null}
        </Box>
      </SegmentedListItem.Leading>
      <Text maxLines={1} overflow="ellipsis" style={{ fontWeight: "500" }}>
        {row.title}
      </Text>
      <SegmentedListItem.Supporting>
        <Column verticalArrangement={{ spacedBy: 4 }}>
          <Text
            style={{ typography: "bodyMedium" }}
            maxLines={1}
            overflow="ellipsis"
          >
            {row.detail}
          </Text>
          {compact ? pill : null}
        </Column>
      </SegmentedListItem.Supporting>
      {/* The row's label clears every slot but this one */}
      <SegmentedListItem.Trailing>
        <Box modifiers={[clearAndSetSemantics()]}>{compact ? null : pill}</Box>
      </SegmentedListItem.Trailing>
    </SegmentedListItem>
  );
}
