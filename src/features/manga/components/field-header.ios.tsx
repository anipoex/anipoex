import { Button, HStack, Spacer, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityLabel,
  buttonBorderShape,
  buttonStyle,
  disabled,
  foregroundStyle,
  frame,
  labelStyle,
  lineLimit,
  monospacedDigit,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { Text } from "@/components/native/swift-ui/text";
import { Icon, Icons } from "@/components/ui/icon";

export interface HeaderProps {
  title: string;
  /** A value read under the title, like the score being picked. */
  subtitle?: string;
  onCancel: () => void;
  onConfirm: () => void;
  /** OK waits for the edit to change something. */
  canConfirm: boolean;
  /** What VoiceOver calls the confirm button. */
  confirmLabel?: string;
}

/** A field view's title bar, iOS's own sheet pattern: Cancel, title, OK. */
export function Header({
  title,
  subtitle,
  onCancel,
  onConfirm,
  canConfirm,
  confirmLabel = "OK",
}: HeaderProps) {
  return (
    <HStack spacing={8} modifiers={[padding({ all: 16 })]}>
      <Button
        onPress={onCancel}
        modifiers={[
          buttonStyle("glass"),
          buttonBorderShape("circle"),
          labelStyle("iconOnly"),
          foregroundStyle("secondary"),
          accessibilityLabel("Cancel"),
        ]}
      >
        <Icon
          name={Icons.close}
          color="inherit"
          modifiers={[frame({ width: 20, height: 20 })]}
        />
      </Button>
      <Spacer />
      <VStack spacing={2}>
        <Text
          textStyle="headline"
          modifiers={[lineLimit(1), accessibilityAddTraits(["isHeader"])]}
        >
          {title}
        </Text>
        {subtitle != null && (
          <Text
            textStyle="footnote"
            modifiers={[monospacedDigit(), foregroundStyle("secondary")]}
          >
            {subtitle}
          </Text>
        )}
      </VStack>
      <Spacer />
      <Button
        onPress={onConfirm}
        modifiers={[
          buttonStyle("glassProminent"),
          buttonBorderShape("circle"),
          labelStyle("iconOnly"),
          disabled(!canConfirm),
          accessibilityLabel(confirmLabel),
        ]}
      >
        <Icon
          name={Icons.check}
          color="inherit"
          modifiers={[frame({ width: 20, height: 20 })]}
        />
      </Button>
    </HStack>
  );
}
