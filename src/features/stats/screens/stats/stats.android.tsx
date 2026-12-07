import { Box, Column, Row, Spacer, TextButton } from "@expo/ui/jetpack-compose";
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
import { Progress } from "@/components/ui/progress";
import { SettingsPage } from "@/features/settings/components/settings-page";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import type { Delta, Period, PeriodStats } from "../../utils/period";
import { chaptersLabel } from "../../utils/reading-stats";
import { type RecentRow, useRecent } from "./hooks/use-recent";
import { type StatsData, useStats } from "./hooks/use-stats";
import { openRecent, type StatusTone } from "./utils";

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
  const m3 = useThemeM3Colors();
  const { reading, failed, retry, openAniList, stats, period, setPeriod } =
    data;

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
            <Column verticalArrangement={{ spacedBy: 12 }}>
              <Text
                style={{ typography: "bodyMedium" }}
                color={m3.onSurfaceVariant}
              >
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
                <LoadingState />
              </Box>
            )}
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

/** A card's title row: the title, then an action that may shorten. */
function CardHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <Row verticalAlignment="center">
      <Text
        style={{ typography: "titleMedium" }}
        maxLines={1}
        overflow="ellipsis"
        modifiers={[weight(1), heading()]}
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
  if (!streak || !reading) return null;
  const { chapters, daysRead, finished, days } = stats;

  const cards = [
    <KpiCard
      key="chapters"
      icon={Icons.cover}
      title="Chapters"
      value={chapters.value.toLocaleString()}
      delta={chapters.delta}
      spoken={chaptersLabel(chapters.value)}
      chart={<Spark values={days.map((d) => d.chapters)} color={m3.primary} />}
    />,
    <KpiCard
      key="days"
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
      spoken={`${streak.label}${streak.best ? `, ${streak.best.toLowerCase()}` : ""}`}
      chart={<Strip days={reading.days} />}
    />,
    <KpiCard
      key="finished"
      icon={Icons.finished}
      title="Finished"
      value={String(finished.value)}
      delta={finished.delta}
      spoken={`${finished.value} finished`}
      chart={<Spark values={days.map((d) => d.finished)} color={m3.tertiary} />}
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
  const m3 = useThemeM3Colors();
  const tone = delta
    ? { up: m3.primary, down: m3.error, flat: m3.onSurfaceVariant }[delta.trend]
    : m3.onSurfaceVariant;

  return (
    <Column
      verticalArrangement={{ spacedBy: 8 }}
      modifiers={[
        ...cardModifiers(m3).slice(0, 3),
        padding(14, 14, 14, 14),
        semantics({
          contentDescription: `${title}: ${spoken}${delta ? `, ${delta.spoken}` : ""}`,
        }),
      ]}
    >
      <Row
        verticalAlignment="center"
        horizontalArrangement={{ spacedBy: 6 }}
        modifiers={[clearAndSetSemantics()]}
      >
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
      <Row verticalAlignment="center" modifiers={[clearAndSetSemantics()]}>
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
      <Box modifiers={[clearAndSetSemantics()]}>{chart}</Box>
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
          [m3.primaryContainer, before],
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

function Chapters({
  data: { stats, legend, failed, retry },
}: {
  data: StatsData;
}) {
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
        <Row
          verticalAlignment="bottom"
          modifiers={[
            fillMaxWidth(),
            semantics({
              contentDescription: `${stats.summary}. ${groups.map((g) => g.spoken).join(", ")}`,
            }),
          ]}
        >
          {groups.map((group) => (
            <Column
              key={group.name}
              horizontalAlignment="center"
              verticalArrangement={{ spacedBy: 6 }}
              modifiers={[weight(1), clearAndSetSemantics()]}
            >
              <Row
                verticalAlignment="bottom"
                horizontalArrangement={{ spacedBy: 3 }}
                modifiers={[height(CHART)]}
              >
                {(
                  [
                    [group.before, m3.primaryContainer],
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
                {group.label}
              </Text>
            </Column>
          ))}
        </Row>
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
        action={
          <Text
            style={{ typography: "labelLarge" }}
            color={m3.onSurfaceVariant}
            softWrap={false}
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
              modifiers={[
                semantics({
                  contentDescription: `${genre}: ${chaptersLabel(chapters)}${share ? `, ${share}` : ""}`,
                }),
              ]}
            >
              <Row modifiers={[clearAndSetSemantics()]}>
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
              <Box modifiers={[clearAndSetSemantics()]}>
                <Progress value={chapters} maxValue={top} size="sm" />
              </Box>
              {share ? (
                <Text
                  style={{ typography: "bodySmall" }}
                  color={m3.onSurfaceVariant}
                  modifiers={[clearAndSetSemantics()]}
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
  const { rows, failed } = useRecent();
  const compact = useCompact();
  const m3 = useThemeM3Colors();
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
        <TextButton
          onClick={openRecent}
          modifiers={
            compact ? [semantics({ contentDescription: "View all" })] : []
          }
        >
          {compact ? (
            <Icon name={Icons.chevronRight} color={m3.primary} />
          ) : (
            <Text style={{ typography: "labelLarge" }} color={m3.primary}>
              View all
            </Text>
          )}
        </TextButton>
      </Row>
      {!rows ? (
        <Box modifiers={[fillMaxWidth(), height(120)]}>
          {failed ? (
            <EmptyState compact title="Couldn't load your list" />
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
}: {
  row: RecentRow;
  index: number;
  count: number;
  compact: boolean;
}) {
  const m3 = useThemeM3Colors();
  const color: Record<StatusTone, string> = {
    primary: m3.primary,
    success: m3.tertiary,
    warning: m3.secondary,
    info: m3.secondary,
    muted: m3.onSurfaceVariant,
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
