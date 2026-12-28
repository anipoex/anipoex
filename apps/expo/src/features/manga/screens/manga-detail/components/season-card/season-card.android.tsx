import {
  Box,
  Column,
  FilledTonalButton,
  Row,
  Spacer,
} from "@expo/ui/jetpack-compose";
import {
  background,
  clip,
  combinedClickable,
  fillMaxWidth,
  matchParentSize,
  padding,
  Shapes,
  semantics,
  size,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { useRouter } from "expo-router";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { heading as asHeading } from "@/components/native/jetpack-compose/heading";
import { IconButton } from "@/components/native/jetpack-compose/icon-button";
import { Image } from "@/components/native/jetpack-compose/image";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { addToPlanning } from "@/features/manga/state/planning-adds";
import { mangaHref, mangaKey } from "@/features/manga/utils/manga-key";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { hideWithUndo, useSeasonCard } from "./hooks/use-season-card";
import type { SeasonCardProps } from "./season-card";

/** A tonal card as the tracking one above it; each row one TalkBack node. */
export function SeasonCard({ manga }: SeasonCardProps) {
  const card = useSeasonCard(manga);
  const router = useRouter();
  const m3 = useThemeM3Colors();
  if (!card) return null;
  const { heading, rows, target } = card;
  const large = rows.length === 1 && !!target;

  return (
    <Column
      verticalArrangement={{ spacedBy: 8 }}
      modifiers={[
        fillMaxWidth(),
        clip(Shapes.RoundedCorner(24)),
        background(m3.surfaceContainerHigh),
        padding(16, 8, 8, 16),
      ]}
    >
      <Row verticalAlignment="center" modifiers={[fillMaxWidth()]}>
        <Text
          style={{ typography: "titleSmall" }}
          color={m3.onSurfaceVariant}
          modifiers={[weight(1), asHeading()]}
        >
          {heading}
        </Text>
        {target ? (
          <IconButton onClick={() => hideWithUndo(target.id)}>
            <Icon
              name={Icons.close}
              accessibilityLabel={`Hide ${target.title}`}
              color="inherit"
            />
          </IconButton>
        ) : (
          // The button's height, so the rows start where they do with it.
          <Spacer modifiers={[size(0, 40)]} />
        )}
      </Row>
      {rows.map((row) => (
        <Row
          key={row.id}
          verticalAlignment="center"
          horizontalArrangement={{ spacedBy: 12 }}
          modifiers={[
            fillMaxWidth(),
            clip(Shapes.RoundedCorner(12)),
            combinedClickable({
              onClick: () =>
                router.push(mangaHref(mangaKey("anilist", row.id))),
            }),
            semantics({ contentDescription: row.label }),
            padding(0, 4, 8, 4),
            clearAndSetSemantics(),
          ]}
        >
          <Box
            modifiers={[
              large ? size(56, 84) : size(32, 48),
              clip(Shapes.RoundedCorner(8)),
              background(m3.surfaceContainerHighest),
            ]}
          >
            {row.cover && (
              <Image
                source={{ uri: row.cover }}
                modifiers={[matchParentSize()]}
              />
            )}
          </Box>
          <Column modifiers={[weight(1)]}>
            <Text
              style={{ typography: "titleSmall" }}
              maxLines={2}
              overflow="ellipsis"
            >
              {row.title}
            </Text>
            <Text
              style={{ typography: "bodySmall" }}
              color={m3.onSurfaceVariant}
              maxLines={2}
              overflow="ellipsis"
            >
              {row.line}
            </Text>
          </Column>
          <Icon name={Icons.chevronRight} color={m3.onSurfaceVariant} />
        </Row>
      ))}
      {target && (
        <FilledTonalButton
          onClick={() => void addToPlanning(target.id)}
          modifiers={[
            semantics({
              contentDescription: `Add to Planning, ${target.title}`,
            }),
          ]}
        >
          <Text
            style={{ typography: "labelLarge" }}
            modifiers={[clearAndSetSemantics()]}
          >
            Add to Planning
          </Text>
        </FilledTonalButton>
      )}
    </Column>
  );
}
