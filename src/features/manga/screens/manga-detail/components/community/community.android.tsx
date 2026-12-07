import { Box, Column, Row, Shape, Surface } from "@expo/ui/jetpack-compose";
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
import { useWindowDimensions } from "react-native";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { heading } from "@/components/native/jetpack-compose/heading";
import { role } from "@/components/native/jetpack-compose/role";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { useThemeColor } from "@/hooks/use-theme-color";
import { openExternal } from "@/utils/open-external";
import type { CommunityProps } from "./community";
import { UNLOADED } from "./constants";
import { useCommunity } from "./hooks/use-community";
import { type CommunitySlice, chunk, forumUrl, statColumns } from "./utils";

const CARD = Shape.RoundedCorner({
  cornerRadii: { topStart: 24, topEnd: 24, bottomStart: 24, bottomEnd: 24 },
});
const SMALL = { typography: "bodySmall" } as const;
type Palette = Record<CommunitySlice["color"], string>;

/** The Community tab's tonal cards; reviews and threads open AniList. */
export function Community({ mangaId, loading, onRetry }: CommunityProps) {
  const { stats, distribution, distributionLabel, reviews, complete } =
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
  if (!complete)
    return loading ? (
      <LoadingState />
    ) : (
      <EmptyState
        {...UNLOADED}
        actions={onRetry && [{ label: "Try again", onPress: onRetry }]}
      />
    );

  return (
    <Column verticalArrangement={{ spacedBy: 12 }}>
      {(stats.length > 0 || distribution.length > 0) && (
        <Surface
          color={m3.surfaceContainerLow}
          shape={CARD}
          modifiers={[fillMaxWidth()]}
        >
          <Column
            verticalArrangement={{ spacedBy: 14 }}
            modifiers={[fillMaxWidth(), padding(16, 16, 16, 16)]}
          >
            {rows.map((row) => (
              <Row key={row[0]?.label} horizontalArrangement={{ spacedBy: 12 }}>
                {row.map((stat) => (
                  <Column
                    key={stat.label}
                    modifiers={[
                      weight(1),
                      semantics({ contentDescription: stat.spoken }),
                    ]}
                  >
                    <Row
                      verticalAlignment="center"
                      horizontalArrangement={{ spacedBy: 6 }}
                    >
                      {stat.band && (
                        <Box
                          modifiers={[
                            size(8, 8),
                            clip(Shapes.Circle),
                            background(palette[stat.band]),
                          ]}
                        />
                      )}
                      <Text
                        style={{ typography: "titleMedium" }}
                        modifiers={[clearAndSetSemantics()]}
                      >
                        {stat.value}
                      </Text>
                    </Row>
                    <Text
                      style={SMALL}
                      color={m3.onSurfaceVariant}
                      modifiers={[clearAndSetSemantics()]}
                    >
                      {stat.label}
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
        </Surface>
      )}

      <Text style={{ typography: "titleMedium" }} modifiers={[heading()]}>
        Reviews
      </Text>
      {reviews.length ? (
        reviews.map((review) => (
          <Surface
            key={review.id}
            color={m3.surfaceContainerLow}
            shape={CARD}
            onClick={() => openExternal(review.url)}
            modifiers={[
              fillMaxWidth(),
              role("button"),
              semantics({
                contentDescription: `${review.spoken}, opens on AniList`,
              }),
            ]}
          >
            <Column
              verticalArrangement={{ spacedBy: 6 }}
              modifiers={[
                fillMaxWidth(),
                padding(16, 16, 16, 16),
                clearAndSetSemantics(),
              ]}
            >
              <Text style={{ typography: "titleSmall" }}>
                {`${review.author} · ${review.score}/100 · ${review.votes} helpful`}
              </Text>
              <Text
                style={{ typography: "bodyMedium" }}
                color={m3.onSurfaceVariant}
                maxLines={4}
                overflow="ellipsis"
              >
                {review.summary}
              </Text>
              <Row
                verticalAlignment="center"
                horizontalArrangement={{ spacedBy: 4 }}
              >
                <Text style={{ typography: "labelLarge" }} color={m3.primary}>
                  Read on AniList
                </Text>
                <Icon name={Icons.openExternal} size={14} color={m3.primary} />
              </Row>
            </Column>
          </Surface>
        ))
      ) : (
        <Text style={{ typography: "bodyMedium" }} color={m3.onSurfaceVariant}>
          No reviews yet
        </Text>
      )}

      <Surface
        color={m3.surfaceContainerLow}
        shape={CARD}
        onClick={() => openExternal(forumUrl(mangaId))}
        modifiers={[
          fillMaxWidth(),
          role("button"),
          semantics({
            contentDescription: "Discussions on AniList, opens the forum",
          }),
        ]}
      >
        <Row
          verticalAlignment="center"
          horizontalArrangement={{ spacedBy: 8 }}
          modifiers={[
            fillMaxWidth(),
            padding(16, 16, 16, 16),
            clearAndSetSemantics(),
          ]}
        >
          <Text modifiers={[weight(1)]}>Discussions on AniList</Text>
          <Icon
            name={Icons.openExternal}
            size={16}
            color={m3.onSurfaceVariant}
          />
        </Row>
      </Surface>
    </Column>
  );
}

/** Dots and percentages, three to a row so the names fit a phone. */
function Legend({
  slices,
  palette,
  color,
}: {
  slices: CommunitySlice[];
  palette: Palette;
  color: string;
}) {
  const rows = chunk(slices, 3);

  return (
    <Column
      verticalArrangement={{ spacedBy: 4 }}
      modifiers={[clearAndSetSemantics()]}
    >
      {rows.map((row) => (
        <Row
          key={row[0]?.status}
          horizontalArrangement={{ spacedBy: 12 }}
          verticalAlignment="center"
        >
          {row.map((slice) => (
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
        </Row>
      ))}
    </Column>
  );
}
