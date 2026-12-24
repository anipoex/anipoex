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
import { Loader } from "@/components/ui/loader";
import { Menu } from "@/components/ui/menu";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useTrackerRow } from "./hooks/use-tracker-row";
import type { TrackerRowProps } from "./tracker-row";

const LOGO = { width: 16, height: 16 };

export function TrackerRow(props: TrackerRowProps) {
  const { name, logo } = props.tracker;
  const row = useTrackerRow(props);
  const [muted, warning, destructive] = useThemeColor([
    "muted",
    "warning-foreground",
    "destructive",
  ]);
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
        accessibilityLabel(`${name}, ${row.spoken}`),
      ]}
    >
      <RNHostView matchContents>
        <Image source={logo} style={LOGO} />
      </RNHostView>
      <Text modifiers={[foregroundStyle("primary")]}>{name}</Text>
      <Spacer />
      <Text
        textStyle="subheadline"
        modifiers={[
          foregroundStyle(
            row.tone ? { warning, destructive }[row.tone] : "secondary",
          ),
          multilineTextAlignment("trailing"),
        ]}
      >
        {row.text}
      </Text>
      {row.busy ? (
        <Loader size="sm" />
      ) : (
        <Icon
          name={row.onPress ? Icons.chevronRight : Icons.chevronDown}
          size={13}
          muted
        />
      )}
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
