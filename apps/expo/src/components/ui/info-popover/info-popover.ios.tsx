import { Button, HStack, Popover, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  buttonStyle,
  contentShape,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import { Text } from "@/components/native/swift-ui/text";
import { Icon, Icons } from "@/components/ui/icon";
import { useThemeColor } from "@/hooks/use-theme-color";
import type { InfoPopoverProps } from "./info-popover";

const WRAP = [fixedSize({ horizontal: false, vertical: true })];

/** A popover bubble (not a sheet) from an info button in the header. */
export function InfoPopover({
  label,
  title,
  text,
  items,
  note,
  warning,
}: InfoPopoverProps) {
  const [open, setOpen] = useState(false);
  const tint = useThemeColor("warning-foreground");

  return (
    <Popover isPresented={open} onIsPresentedChange={setOpen} arrowEdge="top">
      <Popover.Trigger>
        <Button
          onPress={() => setOpen(true)}
          modifiers={[
            buttonStyle("borderless"),
            ...(label ? [accessibilityLabel(label)] : []),
          ]}
        >
          {warning ? (
            <HStack
              spacing={4}
              alignment="firstTextBaseline"
              modifiers={[
                foregroundStyle(tint),
                // Taps reach 13pt past the text (44pt at the default size),
                // and the layout keeps the text's height at any text size.
                padding({ vertical: 13 }),
                contentShape(shapes.rectangle()),
                padding({ vertical: -13 }),
              ]}
            >
              {/* A text style, not a size: the glyph grows with Dynamic Type. */}
              <Icon
                name={Icons.info}
                color="inherit"
                modifiers={[font({ textStyle: "subheadline" })]}
              />
              <Text
                textStyle="subheadline"
                modifiers={[multilineTextAlignment("leading"), ...WRAP]}
              >
                {warning}
              </Text>
            </HStack>
          ) : (
            // A plain glyph only takes taps on its strokes.
            <Icon
              name={Icons.info}
              size={17}
              color="inherit"
              modifiers={[
                frame({ width: 30, height: 30 }),
                contentShape(shapes.rectangle()),
              ]}
            />
          )}
        </Button>
      </Popover.Trigger>
      <Popover.Content>
        <VStack
          alignment="leading"
          spacing={8}
          modifiers={[frame({ width: 280, alignment: "leading" }), padding()]}
        >
          {title && (
            <Text weight="semibold" modifiers={WRAP}>
              {title}
            </Text>
          )}
          {text && (
            <Text textStyle="subheadline" modifiers={WRAP}>
              {text}
            </Text>
          )}
          {items && (
            <VStack alignment="leading" spacing={4}>
              {items.map((item) => (
                <Text key={item} textStyle="subheadline" modifiers={WRAP}>
                  {`• ${item}`}
                </Text>
              ))}
            </VStack>
          )}
          {note && (
            <Text
              textStyle="subheadline"
              modifiers={[foregroundStyle("secondary"), ...WRAP]}
            >
              {note}
            </Text>
          )}
        </VStack>
      </Popover.Content>
    </Popover>
  );
}
