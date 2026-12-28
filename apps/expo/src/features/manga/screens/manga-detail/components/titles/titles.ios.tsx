import {
  Button,
  HStack,
  Popover,
  ScrollView,
  Spacer,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityHint,
  accessibilityLabel,
  buttonStyle,
  contentShape,
  fixedSize,
  foregroundStyle,
  frame,
  lineLimit,
  multilineTextAlignment,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import { Text } from "@/components/native/swift-ui/text";
import { Icon, Icons } from "@/components/ui/icon";
import { copyText } from "@/utils/copy-url";
import type { TitlesProps } from "./titles";

const SECONDARY = foregroundStyle("secondary");
const WRAP = fixedSize({ horizontal: false, vertical: true });

/** A popover bubble from the titles line, one row to copy per title. */
export function Titles({ titles }: TitlesProps) {
  const [open, setOpen] = useState(false);
  if (titles.length < 2) return null;

  const copy = (title: string) => {
    setOpen(false);
    copyText(title, "title");
  };

  return (
    <Popover isPresented={open} onIsPresentedChange={setOpen} arrowEdge="top">
      <Popover.Trigger>
        <Button
          onPress={() => setOpen(true)}
          modifiers={[
            buttonStyle("plain"),
            accessibilityHint("Lists every title to copy"),
          ]}
        >
          <Text
            textStyle="subheadline"
            modifiers={[
              SECONDARY,
              lineLimit(1),
              contentShape(shapes.rectangle()),
            ]}
          >
            {titles
              .slice(1)
              .map((row) => row.title)
              .join(" · ")}
          </Text>
        </Button>
      </Popover.Trigger>
      <Popover.Content>
        {/* Sized to its rows up to the cap, then it scrolls. */}
        <ScrollView
          modifiers={[frame({ width: 300 }), frame({ maxHeight: 420 })]}
        >
          <VStack spacing={0} modifiers={[padding({ vertical: 8 })]}>
            {titles.map((row) => (
              <Button
                key={row.title}
                onPress={() => copy(row.title)}
                modifiers={[
                  buttonStyle("plain"),
                  accessibilityLabel(`${row.label}, ${row.title}`),
                  accessibilityHint("Copies the title"),
                ]}
              >
                <HStack
                  spacing={12}
                  modifiers={[
                    padding({ horizontal: 16, vertical: 8 }),
                    contentShape(shapes.rectangle()),
                  ]}
                >
                  <VStack alignment="leading" spacing={2}>
                    <Text textStyle="caption" modifiers={[SECONDARY]}>
                      {row.label}
                    </Text>
                    <Text
                      textStyle="subheadline"
                      modifiers={[multilineTextAlignment("leading"), WRAP]}
                    >
                      {row.title}
                    </Text>
                  </VStack>
                  <Spacer />
                  <Icon name={Icons.copy} size={15} muted />
                </HStack>
              </Button>
            ))}
          </VStack>
        </ScrollView>
      </Popover.Content>
    </Popover>
  );
}
