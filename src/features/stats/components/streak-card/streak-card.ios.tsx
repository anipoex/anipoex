import {
  Capsule,
  HStack,
  RoundedRectangle,
  Spacer,
  VStack,
  ZStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityHidden,
  accessibilityLabel,
  contentShape,
  foregroundStyle,
  frame,
  glassEffect,
  onTapGesture,
  opacity,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { Text } from "@/components/native/swift-ui/text";
import { Icon, Icons } from "@/components/ui/icon";
import { useThemeColor } from "@/hooks/use-theme-color";
import {
  addDays,
  daysLabel,
  shortDate,
  streakLabel,
} from "../../utils/reading-stats";
import type { StreakCardProps } from "./streak-card";

export function StreakCard({
  stats,
  caption,
  dates,
  chart,
  onPress,
}: StreakCardProps) {
  const primary = useThemeColor("primary");
  const { days } = stats;
  const label = `${streakLabel(stats.streak)} reading streak${caption ? `, ${caption}` : ""}`;

  return (
    <VStack
      alignment="leading"
      spacing={10}
      modifiers={[
        frame({ maxWidth: Infinity, alignment: "leading" }),
        // On its own, as Home's card: in a List the row is the card.
        ...(onPress
          ? [
              padding({ all: 16 }),
              glassEffect({
                glass: { variant: "regular", interactive: true },
                shape: "roundedRectangle",
                cornerRadius: 18,
              }),
              contentShape(shapes.roundedRectangle({ cornerRadius: 18 })),
              onTapGesture(onPress),
              accessibilityElement("ignore"),
              accessibilityLabel(`${label}. ${daysLabel(days)}`),
              accessibilityAddTraits(["isButton"]),
            ]
          : []),
      ]}
    >
      <HStack spacing={12}>
        <ZStack modifiers={[frame({ width: 40, height: 40 })]}>
          <RoundedRectangle
            cornerRadius={10}
            modifiers={[foregroundStyle(primary), opacity(0.15)]}
          />
          <Icon name={Icons.streak} size={17} color={primary} />
        </ZStack>
        <VStack alignment="leading" spacing={2}>
          <Text textStyle="title2" weight="bold">
            {streakLabel(stats.streak)}
          </Text>
          <Text
            textStyle="subheadline"
            modifiers={[foregroundStyle("secondary")]}
          >
            {caption ?? "Reading streak"}
          </Text>
        </VStack>
        <Spacer />
        {onPress && <Icon name={Icons.chevronRight} size={13} muted />}
      </HStack>
      {chart && (
        <VStack modifiers={[accessibilityHidden()]}>{chart.view}</VStack>
      )}
      {chart && (
        <Text
          textStyle="subheadline"
          modifiers={[foregroundStyle("secondary")]}
        >
          {chart.label}
        </Text>
      )}
      {!chart && (
        <HStack
          spacing={4}
          modifiers={
            onPress
              ? []
              : [
                  accessibilityElement("ignore"),
                  accessibilityLabel(daysLabel(days)),
                ]
          }
        >
          {days.map((read, i) => (
            <Capsule
              // biome-ignore lint/suspicious/noArrayIndexKey: the index is the day
              key={i}
              modifiers={[
                frame({ maxWidth: Infinity, minHeight: 6, maxHeight: 6 }),
                foregroundStyle(
                  read
                    ? primary
                    : { type: "hierarchical", style: "quaternary" },
                ),
              ]}
            />
          ))}
        </HStack>
      )}
      {dates && !chart && (
        <HStack modifiers={[accessibilityHidden()]}>
          <Text textStyle="caption" modifiers={[foregroundStyle("secondary")]}>
            {shortDate(addDays(new Date(), 1 - days.length))}
          </Text>
          <Spacer />
          <Text textStyle="caption" modifiers={[foregroundStyle("secondary")]}>
            Today
          </Text>
        </HStack>
      )}
    </VStack>
  );
}
