import { Column, TextButton } from "@expo/ui/jetpack-compose";
import { fillMaxWidth, padding } from "@expo/ui/jetpack-compose/modifiers";
import { SheetHeader } from "@/components/blocks/sheet-header";
import { Text } from "@/components/native/jetpack-compose/text";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { NumberInput } from "@/components/ui/number-input";
import { Footer } from "@/features/manga/components/field-footer";
import {
  OFFSET_LABEL,
  OFFSET_TITLE,
  useOffsetSheet,
} from "./hooks/use-offset-sheet";
import type { OffsetSheetProps } from "./offset-sheet";

export function OffsetSheet({ mangaKey }: OffsetSheetProps) {
  const sheet = useOffsetSheet(mangaKey);

  return (
    // Half-open, M3 cut the footer off once the reset button showed. Over the
    // source sheet's handle, a second one read as two sheets.
    <BottomSheet
      isPresented={sheet.open}
      onDismiss={sheet.close}
      expanded
      showDragIndicator={false}
    >
      <Column>
        <SheetHeader title={OFFSET_TITLE} subtitle={sheet.name} />
        <Column
          verticalArrangement={{ spacedBy: 16 }}
          modifiers={[fillMaxWidth(), padding(16, 0, 16, 0)]}
        >
          <NumberInput
            variant="display"
            description={OFFSET_LABEL}
            value={sheet.value}
            min={0}
            onValueChange={sheet.setValue}
          />
          <Text style={{ typography: "bodyMedium" }}>{sheet.note}</Text>
          {sheet.custom && (
            <TextButton onClick={sheet.backToAutomatic}>
              <Text style={{ typography: "labelLarge" }}>
                {sheet.autoLabel}
              </Text>
            </TextButton>
          )}
        </Column>
        <Footer
          onCancel={sheet.close}
          onConfirm={sheet.confirm}
          canConfirm={sheet.dirty}
        />
      </Column>
    </BottomSheet>
  );
}
