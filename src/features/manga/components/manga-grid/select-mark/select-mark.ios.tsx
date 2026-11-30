import { ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityLabel,
  background,
  contentShape,
  frame,
  onTapGesture,
  padding,
  shapes,
  strokeBorder,
} from "@expo/ui/swift-ui/modifiers";
import { useValue } from "@legendapp/state/react";
import { Icon, Icons } from "@/components/ui/icon";
import { COVER_RADIUS } from "@/features/manga/components/manga-card/constants";
import { select$, toggleSelect } from "@/features/manga/state/select-mode";
import { useThemeColor } from "@/hooks/use-theme-color";
import type { SelectMarkProps } from "./select-mark";

const radius = COVER_RADIUS.ios;

const RING = 24;

export function SelectMark({ id, label }: SelectMarkProps) {
  const selected = useValue(() => !!select$.ids[id].get());
  const primary = useThemeColor("primary");

  return (
    <ZStack
      modifiers={[
        // The frame, not the ZStack, puts the mark in the corner.
        frame({
          maxWidth: Infinity,
          maxHeight: Infinity,
          alignment: "topLeading",
        }),
        strokeBorder({
          content: primary,
          style: { lineWidth: selected ? 3 : 0 },
          shape: "roundedRectangle",
          cornerRadius: radius,
        }),
        contentShape(shapes.rectangle()),
        onTapGesture(() => toggleSelect(id)),
        accessibilityElement("ignore"),
        ...(label ? [accessibilityLabel(label)] : []),
        accessibilityAddTraits(
          selected ? ["isButton", "isSelected"] : ["isButton"],
        ),
      ]}
    >
      <ZStack
        modifiers={[
          padding({ all: 8 }),
          frame({ width: RING + 16, height: RING + 16 }),
        ]}
      >
        <ZStack
          modifiers={[
            frame({ width: RING, height: RING }),
            background(selected ? primary : "#0000004d", shapes.circle()),
            strokeBorder({
              content: selected ? primary : "#ffffff",
              style: { lineWidth: 2 },
              shape: "circle",
            }),
          ]}
        >
          {selected && <Icon name={Icons.check} size={12} color="#ffffff" />}
        </ZStack>
      </ZStack>
    </ZStack>
  );
}
