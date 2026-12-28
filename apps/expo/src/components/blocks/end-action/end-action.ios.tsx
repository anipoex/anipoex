import { Button } from "@expo/ui/swift-ui";
import { buttonStyle, frame } from "@expo/ui/swift-ui/modifiers";
import { useFont } from "@/components/native/swift-ui/text";
import type { EndActionProps } from "./end-action";

export function EndAction({ label, onPress }: EndActionProps) {
  const font = useFont("body");

  return (
    <Button
      label={label}
      onPress={onPress}
      modifiers={[
        buttonStyle("borderless"),
        font,
        frame({ maxWidth: Infinity }),
      ]}
    />
  );
}
