import { Button, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityHidden,
  buttonStyle,
  fixedSize,
  foregroundStyle,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { Text } from "@/components/native/swift-ui/text";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { NumberInput } from "@/components/ui/number-input";
import { Header } from "@/features/manga/components/field-header.ios";
import {
  OFFSET_LABEL,
  OFFSET_TITLE,
  offsetExample,
  useOffsetSheet,
} from "./hooks/use-offset-sheet";
import type { OffsetSheetProps } from "./offset-sheet";

export function OffsetSheet({ mangaId }: OffsetSheetProps) {
  const sheet = useOffsetSheet(mangaId);

  return (
    <BottomSheet isPresented={sheet.open} onDismiss={sheet.close}>
      <Header
        title={OFFSET_TITLE}
        subtitle={sheet.name}
        onCancel={sheet.close}
        onConfirm={sheet.confirm}
        canConfirm={sheet.dirty}
      />
      <VStack
        alignment="leading"
        spacing={12}
        modifiers={[padding({ horizontal: 16, bottom: 16 })]}
      >
        {/* The field below carries it as its name. */}
        <Text textStyle="subheadline" modifiers={[accessibilityHidden()]}>
          {OFFSET_LABEL}
        </Text>
        <NumberInput
          label={OFFSET_LABEL}
          value={sheet.value}
          min={0}
          onValueChange={sheet.setValue}
        />
        {/* The sheet's fitted height cut it to one line once the button showed. */}
        <Text
          textStyle="footnote"
          modifiers={[
            foregroundStyle("secondary"),
            fixedSize({ horizontal: false, vertical: true }),
          ]}
        >
          {`${sheet.origin} ${offsetExample(sheet.value)}`}
        </Text>
        {sheet.custom && (
          <Button
            label={sheet.autoLabel}
            onPress={sheet.backToAutomatic}
            modifiers={[buttonStyle("bordered")]}
          />
        )}
      </VStack>
    </BottomSheet>
  );
}
