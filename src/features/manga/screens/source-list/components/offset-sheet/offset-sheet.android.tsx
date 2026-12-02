import { Column, TextButton } from "@expo/ui/jetpack-compose";
import { fillMaxWidth, padding } from "@expo/ui/jetpack-compose/modifiers";
import { heading } from "@/components/native/jetpack-compose/heading";
import { Text } from "@/components/native/jetpack-compose/text";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { NumberInput } from "@/components/ui/number-input";
import { Footer } from "@/features/manga/components/field-footer";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import {
  OFFSET_LABEL,
  OFFSET_TITLE,
  offsetExample,
  useOffsetSheet,
} from "./hooks/use-offset-sheet";
import type { OffsetSheetProps } from "./offset-sheet";

export function OffsetSheet({ mangaId }: OffsetSheetProps) {
  const sheet = useOffsetSheet(mangaId);
  const m3 = useThemeM3Colors();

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
        <Column modifiers={[padding(16, 16, 16, 16)]}>
          <Text
            style={{ typography: "titleLarge" }}
            maxLines={1}
            overflow="ellipsis"
            modifiers={[heading()]}
          >
            {OFFSET_TITLE}
          </Text>
          <Text
            style={{ typography: "bodyMedium" }}
            color={m3.onSurfaceVariant}
          >
            {sheet.name}
          </Text>
        </Column>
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
          <Text style={{ typography: "bodyMedium" }}>
            {`${sheet.origin} ${offsetExample(sheet.value)}`}
          </Text>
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
