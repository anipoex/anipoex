import { Typography } from "panelui-native/components/typography";
import { Button } from "panelui-web/button";
import { Sheet } from "panelui-web/sheet";
import { useRef } from "react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { NumberInput } from "@/components/ui/number-input";
import { Footer } from "@/features/manga/components/field-footer";
import {
  OFFSET_LABEL,
  OFFSET_TITLE,
  offsetExample,
  useOffsetSheet,
} from "./hooks/use-offset-sheet";

export interface OffsetSheetProps {
  mangaId: number;
}

/**
 * The chapters a source's page counts before this manga's: a sequel's
 * chapters carried on from its prequel's numbers.
 */
export function OffsetSheet({ mangaId }: OffsetSheetProps) {
  const sheet = useOffsetSheet(mangaId);
  const input = useRef<HTMLInputElement>(null);

  return (
    <BottomSheet isPresented={sheet.open} onDismiss={sheet.close}>
      <Sheet.Header
        title={OFFSET_TITLE}
        description={sheet.name}
        className="p-4"
      />

      <Sheet.Body className="flex flex-col gap-2 px-4 pb-0">
        <Typography type="small">{OFFSET_LABEL}</Typography>
        <NumberInput
          ref={input}
          label={OFFSET_LABEL}
          value={sheet.value}
          min={0}
          onValueChange={sheet.setValue}
          className="w-full"
        />
        <Typography type="body-sm" muted>
          {`${sheet.origin} ${offsetExample(sheet.value)}`}
        </Typography>
        {sheet.custom && (
          <Button
            variant="outline"
            className="self-start"
            onClick={() => {
              sheet.backToAutomatic();
              // The button leaves; focus would fall back to the dialog.
              input.current?.focus();
            }}
          >
            {sheet.autoLabel}
          </Button>
        )}
      </Sheet.Body>

      <Footer
        onCancel={sheet.close}
        onConfirm={sheet.confirm}
        canConfirm={sheet.dirty}
      />
    </BottomSheet>
  );
}
