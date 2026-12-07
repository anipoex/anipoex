import {
  Button,
  HStack,
  Picker,
  RoundedRectangle,
  Section,
  Spacer,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityLabel,
  background,
  buttonStyle,
  clipShape,
  contentShape,
  cornerRadius,
  fixedSize,
  foregroundStyle,
  frame,
  lineLimit,
  listRowBackground,
  listRowInsets,
  onTapGesture,
  padding,
  pickerStyle,
  shapes,
  tag,
} from "@expo/ui/swift-ui/modifiers";
import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { useWindowDimensions } from "react-native";
import { EmptyState } from "@/components/blocks/empty-state";
import { EndAction } from "@/components/blocks/end-action";
import { LoadingState } from "@/components/blocks/loading-state";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
import { Image } from "@/components/native/swift-ui/image";
import { Text } from "@/components/native/swift-ui/text";
import { Icon, type IconName, Icons } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { SettingsPage } from "@/features/settings/components/settings-page";
import { useThemeColor } from "@/hooks/use-theme-color";
import type { Delta, Period, PeriodStats } from "../../utils/period";
import { chaptersLabel } from "../../utils/reading-stats";
import { type RecentRow, useRecent } from "./hooks/use-recent";
import { type StatsData, useStats } from "./hooks/use-stats";
import { openRecent, type StatusTone } from "./utils";

const CHART = 150;
const SPARK = 28;
const ARROWS = { up: "▲ ", down: "▼ ", flat: "" };

/** Theme colors are #rrggbb: a 16% wash for pills, 40% for the period before. */
const wash = (color: string, alpha: string) => `${color}${alpha}`;

/** Past 1.3× text, or on a narrow phone: one KPI a row, short header actions. */
function useCompact() {
  const { fontScale, width } = useWindowDimensions();
  return fontScale >= 1.3 || width < 340;
}

function usePalette() {
  const [primary, success, warning, info, error, card] = useThemeColor([
    "primary",
    "success",
    "warning",
    "info",
    "destructive",
    "surface-secondary",
  ]);
  return { primary, success, warning, info, error, card };
}

export function Stats() {
  const data = useStats();
  const { reading, failed, retry, openAniList, stats, period, setPeriod } =
    data;
  const { card } = usePalette();
  const row = [listRowBackground(card)];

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
      {/* Flush with the cards below, which fill their section */}
      <Section
        modifiers={[
          listRowBackground("clear"),
          listRowInsets({ top: 0, leading: 0, bottom: 0, trailing: 0 }),
        ]}
      >
        <VStack alignment="leading" spacing={12}>
          <Text
            textStyle="subheadline"
            modifiers={[foregroundStyle("secondary")]}
          >
            {stats?.range ?? " "}
          </Text>
          <Picker
            selection={period}
            onSelectionChange={(next) => setPeriod(next as Period)}
            modifiers={[pickerStyle("segmented")]}
          >
            <Text modifiers={[tag("week")]}>Week</Text>
            <Text modifiers={[tag("month")]}>Month</Text>
          </Picker>
          {stats ? <Kpis data={data} stats={stats} /> : <LoadingState />}
        </VStack>
      </Section>
      <Section modifiers={row}>
        <Chapters data={data} />
      </Section>
      <Genres data={data} />
      <Recent />
      {openAniList && (
        <Section modifiers={[listRowBackground("clear")]}>
          <EndAction label="Full stats on AniList" onPress={openAniList} />
        </Section>
      )}
    </SettingsPage>
  );
}

/** A card's title row: the title, then an action that may shorten. */
function CardHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <HStack>
      <Text textStyle="headline" modifiers={[lineLimit(1)]}>
        {title}
      </Text>
      <Spacer />
      {action}
    </HStack>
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
  const { primary, success } = usePalette();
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
      chart={<Spark values={days.map((d) => d.chapters)} color={primary} />}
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
      chart={<Spark values={days.map((d) => d.finished)} color={success} />}
    />,
  ];

  if (compact) return <VStack spacing={10}>{cards}</VStack>;
  return (
    <VStack spacing={10}>
      <HStack spacing={10} alignment="top">
        {cards.slice(0, 2)}
      </HStack>
      <HStack spacing={10} alignment="top">
        {cards.slice(2)}
      </HStack>
    </VStack>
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
  const { success, error, card } = usePalette();
  const secondary = useThemeColor("muted-foreground");
  const tone = delta
    ? { up: success, down: error, flat: secondary }[delta.trend]
    : secondary;

  return (
    <VStack
      alignment="leading"
      spacing={8}
      modifiers={[
        frame({ maxWidth: Infinity, alignment: "leading" }),
        padding({ all: 14 }),
        background(card),
        cornerRadius(22),
        accessibilityElement("ignore"),
        accessibilityLabel(
          `${title}: ${spoken}${delta ? `, ${delta.spoken}` : ""}`,
        ),
      ]}
    >
      <HStack spacing={6}>
        <Icon name={icon} size={13} muted />
        <Text
          textStyle="subheadline"
          modifiers={[foregroundStyle("secondary"), lineLimit(1)]}
        >
          {title}
        </Text>
      </HStack>
      <HStack alignment="firstTextBaseline" spacing={3}>
        <Text textStyle="title" weight="semibold" modifiers={[lineLimit(1)]}>
          {value}
        </Text>
        {unit && (
          <Text textStyle="caption" modifiers={[foregroundStyle("secondary")]}>
            {unit}
          </Text>
        )}
        <Spacer />
        {(delta || badge) && (
          <Pill
            text={delta ? `${ARROWS[delta.trend]}${delta.text}` : (badge ?? "")}
            color={tone}
          />
        )}
      </HStack>
      {chart}
    </VStack>
  );
}

function Pill({ text, color }: { text: string; color: string }) {
  return (
    <Text
      textStyle="caption"
      weight="semibold"
      modifiers={[
        foregroundStyle(color),
        padding({ horizontal: 7, vertical: 2 }),
        background(wash(color, "29")),
        cornerRadius(8),
        fixedSize(),
      ]}
    >
      {text}
    </Text>
  );
}

/** Mini bars, one a day: the shape of the period, no values. */
function Spark({ values, color }: { values: number[]; color: string }) {
  const max = Math.max(1, ...values);
  return (
    <HStack
      alignment="bottom"
      spacing={2}
      modifiers={[frame({ height: SPARK, alignment: "bottom" })]}
    >
      {values.map((value, i) => (
        <RoundedRectangle
          // biome-ignore lint/suspicious/noArrayIndexKey: the index is the day
          key={i}
          cornerRadius={2}
          modifiers={[
            foregroundStyle(value ? color : wash(color, "29")),
            frame({
              maxWidth: Infinity,
              minHeight: Math.max(3, (SPARK * value) / max),
              maxHeight: Math.max(3, (SPARK * value) / max),
            }),
          ]}
        />
      ))}
    </HStack>
  );
}

/** A cell per day: read in primary, not read faint. */
function Strip({ days }: { days: boolean[] }) {
  const { primary } = usePalette();
  return (
    <HStack
      spacing={days.length > 14 ? 1 : 3}
      modifiers={[frame({ height: SPARK })]}
    >
      {days.map((read, i) => (
        <RoundedRectangle
          // biome-ignore lint/suspicious/noArrayIndexKey: the index is the day
          key={i}
          cornerRadius={days.length > 14 ? 1.5 : 4}
          modifiers={[
            foregroundStyle(read ? primary : wash(primary, "29")),
            frame({ maxWidth: Infinity, minHeight: 18, maxHeight: 18 }),
          ]}
        />
      ))}
    </HStack>
  );
}

function Legend({ now, before }: { now: string; before: string }) {
  const { primary } = usePalette();
  return (
    <HStack spacing={10}>
      {(
        [
          [primary, now],
          [wash(primary, "66"), before],
        ] as const
      ).map(([color, label]) => (
        <HStack key={label} spacing={4}>
          <RoundedRectangle
            cornerRadius={4}
            modifiers={[foregroundStyle(color), frame({ width: 8, height: 8 })]}
          />
          <Text
            textStyle="footnote"
            modifiers={[foregroundStyle("secondary"), fixedSize()]}
          >
            {label}
          </Text>
        </HStack>
      ))}
    </HStack>
  );
}

function Chapters({
  data: { stats, legend, failed, retry },
}: {
  data: StatsData;
}) {
  const compact = useCompact();
  const { primary } = usePalette();
  const groups = stats?.groups ?? [];
  const max = Math.max(1, ...groups.flatMap((g) => [g.now, g.before]));
  const bar = groups.length > 4 ? 12 : 22;

  return (
    <VStack alignment="leading" spacing={14}>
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
        <HStack
          alignment="bottom"
          spacing={0}
          modifiers={[
            accessibilityElement("ignore"),
            accessibilityLabel(
              `${stats.summary}. ${groups.map((g) => g.spoken).join(", ")}`,
            ),
          ]}
        >
          {groups.map((group) => (
            <VStack
              key={group.name}
              spacing={6}
              modifiers={[frame({ maxWidth: Infinity })]}
            >
              <HStack
                alignment="bottom"
                spacing={3}
                modifiers={[frame({ height: CHART, alignment: "bottom" })]}
              >
                {[
                  [group.before, wash(primary, "66")],
                  [group.now, primary],
                ].map(([value, color]) => (
                  <RoundedRectangle
                    key={color as string}
                    cornerRadius={4}
                    modifiers={[
                      foregroundStyle(color as string),
                      frame({
                        width: bar,
                        height: Math.max(2, (CHART * (value as number)) / max),
                      }),
                    ]}
                  />
                ))}
              </HStack>
              <Text
                textStyle="caption2"
                modifiers={[
                  foregroundStyle("secondary"),
                  lineLimit(1),
                  fixedSize(),
                ]}
              >
                {group.label}
              </Text>
            </VStack>
          ))}
        </HStack>
      ) : failed ? (
        <EmptyState
          compact
          title="Couldn't load your reading"
          actions={[{ label: "Try again", onPress: retry }]}
        />
      ) : (
        <LoadingState />
      )}
    </VStack>
  );
}

function Genres({
  data: { genres, genresTotal, failed, retry },
}: {
  data: StatsData;
}) {
  const compact = useCompact();
  const { card } = usePalette();
  const top = genres?.[0]?.chapters || 1;

  return (
    <Section modifiers={[listRowBackground(card)]}>
      <CardHeader
        title="Top genres"
        action={
          <Text modifiers={[foregroundStyle("secondary"), fixedSize()]}>
            {compact ? "All" : "All time"}
          </Text>
        }
      />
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
        genres.map(({ genre, chapters }) => {
          const share = genresTotal
            ? `${Math.round((chapters / genresTotal) * 100)}% of chapters`
            : undefined;
          return (
            <VStack
              key={genre}
              alignment="leading"
              spacing={6}
              modifiers={[
                accessibilityElement("ignore"),
                accessibilityLabel(
                  `${genre}: ${chaptersLabel(chapters)}${share ? `, ${share}` : ""}`,
                ),
              ]}
            >
              <HStack>
                <Text modifiers={[lineLimit(1)]}>{genre}</Text>
                <Spacer />
                <Text modifiers={[foregroundStyle("secondary"), fixedSize()]}>
                  {`${chapters.toLocaleString()} ch`}
                </Text>
              </HStack>
              <Progress value={chapters} maxValue={top} size="sm" />
              {share && (
                <Text
                  textStyle="footnote"
                  modifiers={[foregroundStyle("secondary")]}
                >
                  {share}
                </Text>
              )}
            </VStack>
          );
        })
      )}
    </Section>
  );
}

function Recent() {
  const { rows, failed } = useRecent();
  const compact = useCompact();
  const { card, primary } = usePalette();
  if (rows && !rows.length) return null;

  return (
    <Section modifiers={[listRowBackground(card)]}>
      <CardHeader
        title="Recently updated"
        action={
          <Button
            onPress={openRecent}
            modifiers={[
              buttonStyle("borderless"),
              fixedSize(),
              ...(compact ? [accessibilityLabel("View all")] : []),
            ]}
          >
            {compact ? (
              <Icon
                name={Icons.chevronRight}
                size={15}
                color={primary}
                // A borderless button hit-tests only its glyph
                modifiers={[
                  frame({ width: 44, height: 32, alignment: "trailing" }),
                  contentShape(shapes.rectangle()),
                ]}
              />
            ) : (
              <Text modifiers={[foregroundStyle(primary)]}>View all</Text>
            )}
          </Button>
        }
      />
      {!rows ? (
        failed ? (
          <EmptyState compact title="Couldn't load your list" />
        ) : (
          <LoadingState />
        )
      ) : (
        rows.map((row) => (
          <RecentItem key={row.id} row={row} compact={compact} />
        ))
      )}
    </Section>
  );
}

function RecentItem({ row, compact }: { row: RecentRow; compact: boolean }) {
  const router = useRouter();
  const palette = usePalette();
  const secondary = useThemeColor("muted-foreground");
  const color: Record<StatusTone, string> = {
    primary: palette.primary,
    success: palette.success,
    warning: palette.warning,
    info: palette.info,
    muted: secondary,
  };
  const pill = <Pill text={row.status} color={color[row.tone]} />;

  return (
    // A Button row reads twice in VoiceOver: as the List's row and the button
    <HStack
      spacing={12}
      modifiers={[
        ...ROW_FILL,
        onTapGesture(() => router.push(`/manga/${row.id}`)),
        accessibilityElement("ignore"),
        accessibilityLabel(row.spoken),
        accessibilityAddTraits(["isButton"]),
      ]}
    >
      {row.cover ? (
        <Image
          source={{ uri: row.cover }}
          modifiers={[
            frame({ width: 38, height: 54 }),
            clipShape("roundedRectangle", 8),
          ]}
        />
      ) : (
        <Spacer modifiers={[frame({ width: 38, height: 54 })]} />
      )}
      <VStack alignment="leading" spacing={2}>
        <Text modifiers={[lineLimit(1)]}>{row.title}</Text>
        <Text
          textStyle="subheadline"
          modifiers={[foregroundStyle("secondary"), lineLimit(1)]}
        >
          {row.detail}
        </Text>
        {compact && pill}
      </VStack>
      <Spacer />
      {!compact && pill}
    </HStack>
  );
}
