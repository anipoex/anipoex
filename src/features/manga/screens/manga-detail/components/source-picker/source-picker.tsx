import { Typography } from "panelui-native/components/typography";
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

/** Named for the control, not `Source`, which is the shape a registry hands over. */
export function SourcePicker({ manga }: SourcePickerProps) {
  const picker = useSourcePicker(manga);

  return (
    // On a phone it fills its row under the tabs, as a select would.
    <ButtonGroup aria-label="Source" className="min-w-0 max-sm:flex-1">
      <Button
        variant="secondary"
        size="sm"
        shape="pill"
        onClick={picker.open}
        className="min-w-0 shrink max-sm:flex-1 max-sm:justify-start"
      >
        {/* A long source name gives way to the detail's tabs beside it. */}
        <Typography
          type="body-sm"
          weight="medium"
          numberOfLines={1}
          className="text-inherit"
        >
          {picker.label}
        </Typography>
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
