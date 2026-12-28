import { Button, HStack, Spacer, VStack } from "@expo/ui/swift-ui";
import { foregroundStyle } from "@expo/ui/swift-ui/modifiers";
import { useRouter } from "expo-router";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
import { Text } from "@/components/native/swift-ui/text";
import { Icon, Icons } from "@/components/ui/icon";
import { DESCRIPTIONS } from "@/features/settings/constants";
import { useReadingStats } from "@/features/stats/hooks/use-reading-stats";
import { streakLabel } from "@/features/stats/utils/reading-stats";

export function StatsRow() {
  const router = useRouter();
  const stats = useReadingStats();

  return (
    <Button onPress={() => router.push("/stats")}>
      <HStack spacing={8} modifiers={ROW_FILL}>
        <VStack alignment="leading">
          <Text modifiers={[foregroundStyle("primary")]}>Stats</Text>
          <Text
            textStyle="subheadline"
            modifiers={[foregroundStyle("secondary")]}
          >
            {DESCRIPTIONS.stats}
          </Text>
        </VStack>
        <Spacer />
        {stats && (
          <Text modifiers={[foregroundStyle("secondary")]}>
            {streakLabel(stats.streak)}
          </Text>
        )}
        <Icon name={Icons.chevronRight} size={13} muted />
      </HStack>
    </Button>
  );
}
