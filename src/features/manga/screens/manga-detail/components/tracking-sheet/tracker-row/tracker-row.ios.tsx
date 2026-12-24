import { Button, HStack, Spacer, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityElement,
  accessibilityLabel,
  buttonStyle,
  foregroundStyle,
  glassEffect,
  multilineTextAlignment,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { Image } from "react-native";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
import { Text } from "@/components/native/swift-ui/text";
import { RNHostView } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import { mangaupdates } from "@/features/trackers/definitions";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useTrackerRow } from "./hooks/use-tracker-row";
import type { TrackerRowProps } from "./tracker-row";

const LOGO = { width: 16, height: 16 };

export function TrackerRow(props: TrackerRowProps) {
  const row = useTrackerRow(props);
  const [muted, destructive] = useThemeColor(["muted", "destructive"]);
  if (!row) return null;

  const content = (
    <HStack
      spacing={10}
      modifiers={[
        padding({ horizontal: 16, vertical: 12 }),
        ...ROW_FILL,
        glassEffect({
          glass: { variant: "regular", tint: muted, interactive: true },
          shape: "roundedRectangle",
          cornerRadius: 24,
        }),
        accessibilityElement("ignore"),
        accessibilityLabel(`${mangaupdates.name}, ${row.spoken}`),
      ]}
    >
      <RNHostView matchContents>
        <Image source={mangaupdates.logo} style={LOGO} />
      </RNHostView>
      <Text modifiers={[foregroundStyle("primary")]}>{mangaupdates.name}</Text>
      <Spacer />
      <Text
        textStyle="subheadline"
        modifiers={[
          foregroundStyle(row.failed ? destructive : "secondary"),
          multilineTextAlignment("trailing"),
        ]}
      >
        {row.text}
      </Text>
      <Icon
        name={row.onPress ? Icons.chevronRight : Icons.chevronDown}
        size={13}
        muted
      />
    </HStack>
  );

  return (
    <VStack spacing={0} modifiers={[padding({ horizontal: 16, bottom: 16 })]}>
      {row.onPress ? (
        <Button onPress={row.onPress} modifiers={[buttonStyle("plain")]}>
          {content}
        </Button>
      ) : (
        <Menu items={row.menu}>{content}</Menu>
      )}
      {row.dialog}
    </VStack>
  );
}
