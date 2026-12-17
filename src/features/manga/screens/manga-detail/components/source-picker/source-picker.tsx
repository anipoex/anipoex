import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { useSourcePicker } from "../../hooks/use-source-picker";
import { SplitButton } from "../split-button";

export type SourcePickerManga = Pick<
  MangaDetail,
  "id" | "key" | "local" | "title" | "synonyms" | "mediaListEntry"
>;

export interface SourcePickerProps {
  manga: SourcePickerManga;
}

/** Named for the control, not `Source`, which is the shape a registry hands over. */
export function SourcePicker({ manga }: SourcePickerProps) {
  const picker = useSourcePicker(manga);
  return (
    <SplitButton
      label={picker.label}
      onPress={picker.open}
      menu={picker.menu}
      menuLabel={picker.menuLabel}
      dot={picker.ahead > 0}
      fill
      groupLabel="Source"
    />
  );
}
