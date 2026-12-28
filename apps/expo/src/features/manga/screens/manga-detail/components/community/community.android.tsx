import {
  Box,
  Column,
  FlowRow,
  Row,
  TooltipBox,
  type TooltipBoxRef,
} from "@expo/ui/jetpack-compose";
import {
  background,
  clip,
  fillMaxWidth,
  height,
  padding,
  Shapes,
  semantics,
  size,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { useRef } from "react";
import { useWindowDimensions } from "react-native";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { heading } from "@/components/native/jetpack-compose/heading";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icons } from "@/components/ui/icon";
import { SplitBadge } from "@/components/ui/split-badge";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { useThemeColor } from "@/hooks/use-theme-color";
import type { CommunityProps } from "./community";
import { HINT, UNLOADED } from "./constants";
import { useCommunity } from "./hooks/use-community";
import { type CommunitySlice, chunk, statColumns } from "./utils";

const SMALL = { typography: "bodySmall" } as const;
type Palette = Record<CommunitySlice["color"], string>;

/** The cover opens M3's rich tooltip of what AniList's readers say. */
export function Community({
  mangaId,
  loading,
  onRetry,
  children,
}: CommunityProps) {
  const tooltip = useRef<TooltipBoxRef>(null);
  const { stats, distribution, distributionLabel, complete } =
    useCommunity(mangaId);
  const m3 = useThemeM3Colors();
  const [success, info, warning] = useThemeColor([
    "success",
    "info",
    "warning",
  ] as const);
  const palette: Palette = {
    primary: m3.primary,
    success,
    info,
    warning,
    destructive: m3.error,
  };
  const rows = chunk(stats, statColumns(useWindowDimensions().fontScale));
  if (
    mangaId == null ||
    (complete && stats.length === 0 && distribution.length === 0)
  )
    return children({});

  return (
    <TooltipBox ref={tooltip} isPersistent focusable>
      <TooltipBox.RichTooltip>
        <TooltipBox.RichTooltip.Text>
          {/* Our own heading, not the Title slot: see titles.android.tsx. */}
          <Column
            verticalArrangement={{ spacedBy: 14 }}
            modifiers={[padding(0, 10, 0, 8)]}
          >
            <Text
              style={{ typography: "titleSmall" }}
              color={m3.onSurfaceVariant}
              modifiers={[heading()]}
            >
              Community
            </Text>
            {!complete &&
              (loading ? (
                <LoadingState />
              ) : (
                <EmptyState
                  {...UNLOADED}
                  actions={
                    onRetry && [{ label: "Try again", onPress: onRetry }]
                  }
                />
              ))}
            {rows.map((row) => (
              <Row key={row[0]?.label} horizontalArrangement={{ spacedBy: 12 }}>
                {row.map((stat) => (
                  <Column
                    key={stat.label}
                    verticalArrangement={{ spacedBy: 4 }}
                    modifiers={[
                      weight(1),
                      semantics({ contentDescription: stat.spoken }),
                    ]}
                  >
                    {stat.badge ? (
                      <Box modifiers={[clearAndSetSemantics()]}>
                        <SplitBadge
                          segments={[
                            { ...stat.badge, icon: Icons[stat.badge.icon] },
                          ]}
                        />
                      </Box>
                    ) : (
                      <Text
                        style={{ typography: "titleSmall" }}
                        color={m3.onSurface}
                        modifiers={[clearAndSetSemantics()]}
                      >
                        {stat.value}
                      </Text>
                    )}
                    <Text
                      style={{ typography: "titleSmall" }}
                      color={m3.onSurface}
                      modifiers={[clearAndSetSemantics()]}
                    >
                      {stat.label}
                    </Text>
                    <Text
                      style={SMALL}
                      color={m3.onSurfaceVariant}
                      modifiers={[clearAndSetSemantics()]}
                    >
                      {stat.note}
                    </Text>
                  </Column>
                ))}
              </Row>
            ))}
            {distribution.length > 0 && (
              <Column verticalArrangement={{ spacedBy: 8 }}>
                <Row
                  horizontalArrangement={{ spacedBy: 2 }}
                  modifiers={[
                    fillMaxWidth(),
                    height(8),
                    clip(Shapes.RoundedCorner(4)),
                    semantics({
                      contentDescription: `Readers: ${distributionLabel}`,
                    }),
                  ]}
                >
                  {distribution.map((slice) => (
                    <Box
                      key={slice.status}
                      modifiers={[
                        weight(slice.share),
                        height(8),
                        background(palette[slice.color]),
                      ]}
                    />
                  ))}
                </Row>
                {/* The bar's description says it. */}
                <Legend
                  slices={distribution}
                  palette={palette}
                  color={m3.onSurfaceVariant}
                />
              </Column>
            )}
          </Column>
        </TooltipBox.RichTooltip.Text>
      </TooltipBox.RichTooltip>
      {children({
        onPress: () => void tooltip.current?.show(),
        accessibilityHint: HINT,
      })}
    </TooltipBox>
  );
}

/** Dots and percentages, wrapping by entry. */
function Legend({
  slices,
  palette,
  color,
}: {
  slices: CommunitySlice[];
  palette: Palette;
  color: string;
}) {
  return (
    <FlowRow
      horizontalArrangement={{ spacedBy: 12 }}
      verticalArrangement={{ spacedBy: 4 }}
      modifiers={[clearAndSetSemantics()]}
    >
      {slices.map((slice) => (
        <Row
          key={slice.status}
          verticalAlignment="center"
          horizontalArrangement={{ spacedBy: 6 }}
        >
          <Box
            modifiers={[
              size(8, 8),
              clip(Shapes.Circle),
              background(palette[slice.color]),
            ]}
          />
          <Text style={SMALL} color={color}>
            {`${slice.label} ${slice.percent}`}
          </Text>
        </Row>
      ))}
    </FlowRow>
  );
}
