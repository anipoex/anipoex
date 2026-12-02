import { Column } from "@expo/ui/jetpack-compose";
import {
  fillMaxWidth,
  padding,
  verticalScroll,
} from "@expo/ui/jetpack-compose/modifiers";
import { Text } from "@/components/native/jetpack-compose/text";
import { NumberInput } from "@/components/ui/number-input";
import { Progress as ProgressBar } from "@/components/ui/progress";
import { Footer } from "@/features/manga/components/field-footer";
import { ChangesPreview } from "../changes-preview";
import { useProgress } from "./hooks/use-progress";
import type { ProgressProps } from "./progress";

export function Progress({
  form,
  mediaId,
  total,
  onCancel,
  onConfirm,
}: ProgressProps) {
  const { value, step, next, dirty, changes } = useProgress(
    form,
    mediaId,
    total,
  );

  return (
    // The whole view scrolls: in landscape the keyboard leaves no room
    // for a pinned title and footer around the field.
    <Column modifiers={[verticalScroll()]}>
      <Text
        style={{ typography: "titleLarge" }}
        maxLines={1}
        overflow="ellipsis"
        modifiers={[padding(16, 16, 16, 16)]}
      >
        Progress
      </Text>

      <Column
        verticalArrangement={{ spacedBy: 16 }}
        modifiers={[fillMaxWidth(), padding(16, 0, 16, 0)]}
      >
        <NumberInput
          variant="display"
          label="chapters read"
          description={total ? `of ${total} chapters` : "chapters read"}
          value={value}
          min={0}
          max={total ?? Number.MAX_SAFE_INTEGER}
          step={1}
          onValueChange={step}
        />
        {!!total && <ProgressBar value={value} maxValue={total} />}
      </Column>

      <ChangesPreview changes={changes} />

      <Footer
        onCancel={onCancel}
        onConfirm={() => onConfirm(next)}
        canConfirm={dirty}
      />
    </Column>
  );
}
