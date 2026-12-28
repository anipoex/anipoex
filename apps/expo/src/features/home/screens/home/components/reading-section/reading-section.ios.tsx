import { Button, HStack, Spacer, VStack } from "@expo/ui/swift-ui";
import { buttonStyle, padding } from "@expo/ui/swift-ui/modifiers";
import { useRouter } from "expo-router";
import { GUTTER } from "@/components/native/constants";
import { Text, useFont } from "@/components/native/swift-ui/text";
import { StreakCard } from "@/features/stats/components/streak-card";
import { chaptersLabel } from "@/features/stats/utils/reading-stats";
import type { ReadingSectionProps } from "./reading-section";

export function ReadingSection({ title, stats }: ReadingSectionProps) {
  const router = useRouter();
  const statsFont = useFont("body");
  const open = () => router.push("/stats");

  return (
    <VStack alignment="leading" spacing={8}>
      <HStack modifiers={[padding({ horizontal: GUTTER })]}>
        <Text textStyle="title3" weight="bold">
          {title}
        </Text>
        <Spacer />
        <Button
          label="Stats"
          onPress={open}
          modifiers={[buttonStyle("borderless"), statsFont]}
        />
      </HStack>
      <VStack modifiers={[padding({ horizontal: GUTTER })]}>
        <StreakCard
          stats={stats}
          caption={`${chaptersLabel(stats.thisWeek)} this week`}
          onPress={open}
        />
      </VStack>
    </VStack>
  );
}
