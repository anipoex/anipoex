import { Box, Column, Row } from "@expo/ui/jetpack-compose";
import {
  background,
  clickable,
  clip,
  fillMaxWidth,
  height,
  padding,
  Shapes,
  semantics,
  size,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { daysLabel, streakLabel } from "../../utils/reading-stats";
import type { StreakCardProps } from "./streak-card";

export function StreakCard({ stats, caption, onPress }: StreakCardProps) {
  const m3 = useThemeM3Colors();
  const { days } = stats;
  const label = `${streakLabel(stats.streak)} reading streak${caption ? `, ${caption}` : ""}. ${daysLabel(days)}`;

  return (
    <Column
      verticalArrangement={{ spacedBy: 12 }}
      modifiers={[
        fillMaxWidth(),
        clip(Shapes.RoundedCorner(24)),
        background(m3.surfaceContainer),
        ...(onPress ? [clickable(onPress)] : []),
        semantics({ contentDescription: label }),
        padding(16, 16, 16, 16),
      ]}
    >
      <Row
        verticalAlignment="center"
        horizontalArrangement={{ spacedBy: 12 }}
        modifiers={[clearAndSetSemantics()]}
      >
        <Box
          contentAlignment="center"
          modifiers={[
            size(40, 40),
            clip(Shapes.RoundedCorner(12)),
            background(m3.primaryContainer),
          ]}
        >
          <Icon name={Icons.streak} color={m3.onPrimaryContainer} />
        </Box>
        <Column modifiers={[weight(1)]}>
          <Text style={{ typography: "headlineSmall" }}>
            {streakLabel(stats.streak)}
          </Text>
          <Text
            style={{ typography: "bodyMedium" }}
            color={m3.onSurfaceVariant}
          >
            {caption ?? "Reading streak"}
          </Text>
        </Column>
        {onPress && <Icon name={Icons.chevronRight} muted />}
      </Row>
      <Row
        horizontalArrangement={{ spacedBy: 4 }}
        modifiers={[fillMaxWidth(), clearAndSetSemantics()]}
      >
        {days.map((read, i) => (
          <Box
            // biome-ignore lint/suspicious/noArrayIndexKey: the index is the day
            key={i}
            modifiers={[
              weight(1),
              height(6),
              clip(Shapes.RoundedCorner(3)),
              background(read ? m3.primary : m3.surfaceContainerHighest),
            ]}
          />
        ))}
      </Row>
    </Column>
  );
}
