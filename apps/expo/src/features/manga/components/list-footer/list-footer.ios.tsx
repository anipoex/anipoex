import { Button, HStack, VStack } from "@expo/ui/swift-ui";
import {
  buttonStyle,
  foregroundStyle,
  frame,
  onAppear,
} from "@expo/ui/swift-ui/modifiers";
import { Text } from "@/components/native/swift-ui/text";
import { Loader } from "@/components/ui/loader";
import type { ListFooterProps } from "./list-footer";

/**
 * The list's last row: shown, it asks for the next page (`onAppear`, since
 * SwiftUI's `List` has no end-reached event), or a button does when `paused`.
 */
export function ListFooter({
  moreFailed,
  ended,
  failedText,
  endText,
  paused,
  onLoadMore,
}: ListFooterProps) {
  const fill = frame({ maxWidth: Infinity });
  if (moreFailed)
    return (
      <VStack spacing={6} modifiers={[fill]}>
        <Text textStyle="footnote" modifiers={[foregroundStyle("secondary")]}>
          {failedText}
        </Text>
        <Button
          label="Retry"
          onPress={onLoadMore}
          modifiers={[buttonStyle("borderless")]}
        />
      </VStack>
    );
  if (ended)
    return endText ? (
      <Text
        textStyle="footnote"
        modifiers={[foregroundStyle("secondary"), fill]}
      >
        {endText}
      </Text>
    ) : null;
  if (paused)
    return (
      <Button
        label="Load more"
        onPress={onLoadMore}
        modifiers={[buttonStyle("borderless"), fill]}
      />
    );
  return (
    <HStack modifiers={[fill, onAppear(onLoadMore)]}>
      <Loader />
    </HStack>
  );
}
