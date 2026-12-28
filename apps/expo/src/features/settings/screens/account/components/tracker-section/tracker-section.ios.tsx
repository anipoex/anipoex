import { Button, HStack, Section, VStack } from "@expo/ui/swift-ui";
import { foregroundStyle } from "@expo/ui/swift-ui/modifiers";
import { Image } from "react-native";
import { Text, useFont } from "@/components/native/swift-ui/text";
import { Dialog } from "@/components/ui/dialog";
import { RNHostView } from "@/components/ui/host";
import { useRowBackground } from "@/features/settings/hooks/use-row-background";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useTrackerSection } from "./hooks/use-tracker-section";
import type { TrackerSectionProps } from "./tracker-section";

const LOGO = { width: 24, height: 24 };

export function TrackerSection({ tracker, onSignIn }: TrackerSectionProps) {
  const account = useTrackerSection(tracker);
  const rowBackground = useRowBackground();
  const destructive = useThemeColor("destructive");
  const font = useFont("body");

  return (
    <Section
      modifiers={[rowBackground]}
      header={<Text>Also send saves to</Text>}
    >
      <HStack spacing={12}>
        <RNHostView matchContents>
          <Image source={tracker.logo} style={LOGO} />
        </RNHostView>
        <VStack alignment="leading" spacing={2}>
          <Text>{tracker.name}</Text>
          <Text
            textStyle="subheadline"
            modifiers={[
              foregroundStyle(account.expired ? destructive : "secondary"),
            ]}
          >
            {account.status}
          </Text>
        </VStack>
        {/* On its own the list would give it an empty row. */}
        <Dialog {...account.dialog} alert />
      </HStack>
      {account.canSignIn && (
        <Button
          label={`Sign in to ${tracker.name}`}
          onPress={onSignIn}
          modifiers={[font]}
        />
      )}
      {account.canSignOut && (
        <Button
          label={`Sign out of ${tracker.name}`}
          role="destructive"
          onPress={account.signOut}
          modifiers={[font]}
        />
      )}
    </Section>
  );
}
