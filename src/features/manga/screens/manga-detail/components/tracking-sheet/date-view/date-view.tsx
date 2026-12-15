import { Sheet } from "panelui-web/sheet";
import { useState } from "react";
import { SheetHeader } from "@/components/blocks/sheet-header";
import { Calendar } from "@/components/ui/calendar";
import { Footer } from "@/features/manga/components/field-footer";

export interface DateViewProps {
  title: string;
  value?: Date;
  onCancel: () => void;
  onConfirm: (date?: Date) => void;
}

/**
 * The month grid for a start or finish date. `undefined` is a real answer —
 * a fuzzy date is cleared about as often as it is picked, hence Remove.
 */
export function DateView({ title, value, onCancel, onConfirm }: DateViewProps) {
  const [date, setDate] = useState(value);

  return (
    <>
      <SheetHeader title={title} />

      <Sheet.Body className="px-4 pb-0">
        <Calendar
          selected={date}
          onSelect={setDate}
          captionLayout="dropdown"
          className="w-full border-none bg-transparent p-0"
        />
      </Sheet.Body>

      <Footer
        onRemove={() => onConfirm()}
        canRemove={!!date}
        onCancel={onCancel}
        onConfirm={() => onConfirm(date)}
        canConfirm={date?.getTime() !== value?.getTime()}
      />
    </>
  );
}
