import { Button, HStack, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityHidden,
  accessibilityLabel,
  accessibilityRemoveTraits,
  buttonStyle,
  foregroundStyle,
  frame,
  multilineTextAlignment,
} from "@expo/ui/swift-ui/modifiers";
import { useWindowDimensions } from "react-native";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
import { Text } from "@/components/native/swift-ui/text";
import { Icon, Icons } from "@/components/ui/icon";
import type { HiddenSequelsProps } from "./hidden-sequels";
import { useHiddenSequels } from "./hooks/use-hidden-sequels";
import { useShowStatus } from "./hooks/use-show-status";

/** Under Next season: the sequels hidden from the card, with Show. */
export function HiddenSequels({ manga }: HiddenSequelsProps) {
  const { row, status, show } = useShowStatus(useHiddenSequels(manga));
  const { fontScale } = useWindowDimensions();
  if (!row) return null;

  const body = (
    <>
      <HStack spacing={8} alignment="top">
        <Icon
          name={Icons.exclude}
          size={14 * fontScale}
          muted
          modifiers={[accessibilityHidden()]}
        />
        {!status && (
          <VStack
            alignment="leading"
            spacing={2}
            modifiers={[
              frame({ maxWidth: Infinity, alignment: "leading" }),
              accessibilityElement("combine"),
              accessibilityLabel(row.spoken),
            ]}
          >
            <Text
              textStyle="footnote"
              modifiers={[foregroundStyle("secondary")]}
            >
              {`Hidden: ${row.text}`}
            </Text>
            {row.titles && (
              <Text
                textStyle="caption"
                modifiers={[foregroundStyle("secondary")]}
              >
                {row.titles}
              </Text>
            )}
          </VStack>
        )}
      </HStack>
      {/* Kept as the status once pressed, so VoiceOver's focus stays on it. */}
      <Button
        onPress={show}
        modifiers={[
          buttonStyle("borderless"),
          accessibilityLabel(status ?? row.label),
          ...(status
            ? [
                accessibilityRemoveTraits(["isButton"]),
                accessibilityAddTraits(["isStaticText"]),
              ]
            : []),
        ]}
      >
        <Text
          textStyle={status ? "footnote" : "subheadline"}
          weight={status ? undefined : "medium"}
          modifiers={
            status
              ? [
                  foregroundStyle("secondary"),
                  multilineTextAlignment("leading"),
                ]
              : []
          }
        >
          {status ?? "Show"}
        </Text>
      </Button>
    </>
  );
  // Accessibility sizes: Show goes under the text, which keeps the width.
  return fontScale >= 1.5 ? (
    <VStack spacing={8} alignment="leading" modifiers={ROW_FILL}>
      {body}
    </VStack>
  ) : (
    <HStack spacing={8} modifiers={ROW_FILL}>
      {body}
    </HStack>
  );
}
