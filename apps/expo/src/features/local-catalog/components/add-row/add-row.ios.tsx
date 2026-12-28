import { Button, HStack } from "@expo/ui/swift-ui";
import {
  buttonStyle,
  controlSize,
  foregroundStyle,
  frame,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { Text } from "@/components/native/swift-ui/text";
import { openAdd } from "../../utils/open-add";
import type { AddRowProps } from "./add-row";

/** After a search's results: adds the manga by hand. */
export function AddRow({ title }: AddRowProps) {
  return (
    <HStack
      spacing={8}
      modifiers={[frame({ maxWidth: Infinity }), padding({ vertical: 16 })]}
    >
      <Text textStyle="caption" modifiers={[foregroundStyle("secondary")]}>
        Not what you're looking for?
      </Text>
      <Button
        label="Add manually"
        onPress={() => openAdd({ title })}
        modifiers={[buttonStyle("glass"), controlSize("small")]}
      />
    </HStack>
  );
}
