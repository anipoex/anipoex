import { Button, Circle, HStack, ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  foregroundStyle,
  frame,
  glassEffect,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { Text } from "@/components/native/swift-ui/text";
import { Icon, Icons } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useSourcePicker } from "../../hooks/use-source-picker";
import type { SourcePickerProps } from "./source-picker";

/** A plain button takes taps only on its label: each half fills its slot. */
const SLOT = [frame({ height: 32 }), contentShape(shapes.rectangle())];

export function SourcePicker({ manga }: SourcePickerProps) {
  const picker = useSourcePicker(manga);
  const success = useThemeColor("success");

  // One glass capsule for both halves, as a native toolbar groups its items.
  return (
    <HStack
      spacing={0}
      modifiers={[
        glassEffect({
          glass: { variant: "regular", interactive: true },
          shape: "capsule",
        }),
      ]}
    >
      <Button onPress={picker.open} modifiers={[buttonStyle("plain")]}>
        <Text
          textStyle="subheadline"
          modifiers={[
            padding({ leading: 12, trailing: 6 }),
            ...SLOT,
            foregroundStyle("secondary"),
          ]}
        >
          {picker.label}
        </Text>
      </Button>
      <Menu items={picker.menu}>
        <ZStack
          alignment="topTrailing"
          modifiers={[
            frame({ width: 32 }),
            ...SLOT,
            padding({ trailing: 4 }),
            foregroundStyle("secondary"),
            accessibilityLabel(picker.menuLabel),
          ]}
        >
          <Icon
            name={Icons.chevronDown}
            size={14}
            color="inherit"
            modifiers={[frame({ width: 28, height: 32 })]}
          />
          {picker.ahead > 0 && (
            <Circle
              modifiers={[
                frame({ width: 6, height: 6 }),
                padding({ top: 6 }),
                foregroundStyle(success),
              ]}
            />
          )}
        </ZStack>
      </Menu>
    </HStack>
  );
}
