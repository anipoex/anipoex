import { Button } from "panelui-web/button";
import { ButtonGroup } from "panelui-web/button-group";
import { View } from "react-native";
import { Icon, Icons } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { useSourcePicker } from "../../hooks/use-source-picker";

export type SourcePickerManga = Pick<
  MangaDetail,
  "id" | "title" | "synonyms" | "mediaListEntry"
>;

export interface SourcePickerProps {
  manga: SourcePickerManga;
}

/**
 * The source is the scope of the chapter list, so its trigger sits against what
 * it changes. Named for the control rather than `Source`, which is the shape a
 * registry hands over.
 */
export function SourcePicker({ manga }: SourcePickerProps) {
  const picker = useSourcePicker(manga);

  return (
    <ButtonGroup aria-label="Source">
      <Button variant="secondary" size="sm" shape="pill" onClick={picker.open}>
        {picker.label}
      </Button>
      <ButtonGroup.Separator />
      <Menu items={picker.menu}>
        <Button
          variant="secondary"
          size="icon-sm"
          shape="pill"
          aria-label={picker.menuLabel}
          className="relative"
        >
          <Icon name={Icons.chevronDown} size={16} />
          {picker.ahead > 0 && (
            <View className="bg-success absolute top-1 right-1 size-1.5 rounded-full" />
          )}
        </Button>
      </Menu>
    </ButtonGroup>
  );
}
