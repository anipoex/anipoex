import { Column } from "@expo/ui/jetpack-compose";
import {
  fillMaxWidth,
  verticalScroll,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import { useState } from "react";
import { SheetHeader } from "@/components/blocks/sheet-header";
import { Calendar } from "@/components/ui/calendar";
import { Footer } from "@/features/manga/components/field-footer";
import type { DateViewProps } from "./date-view";

export function DateView({ title, value, onCancel, onConfirm }: DateViewProps) {
  const [date, setDate] = useState(value);

  const { isLandscape } = useBreakpoint();

  return (
    <Column>
      <SheetHeader title={title} />

      <Column
        modifiers={[
          fillMaxWidth(),
          ...(isLandscape ? [weight(1)] : []),
          // No padding: the picker brings its own side margins.
          verticalScroll(),
        ]}
      >
        <Calendar selected={date} onSelect={setDate} captionLayout="dropdown" />
      </Column>

      <Footer
        onRemove={() => onConfirm()}
        canRemove={!!date}
        onCancel={onCancel}
        onConfirm={() => onConfirm(date)}
        canConfirm={date?.getTime() !== value?.getTime()}
      />
    </Column>
  );
}
