import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { Image, View } from "react-native";
import { SEMANTIC_COLOR } from "@/components/ui/colors";
import { Icon, Icons } from "@/components/ui/icon";
import {
  STATUS_COLOR,
  STATUS_ICON,
} from "@/features/manga/components/manga-card/constants";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { useThemeColor } from "@/hooks/use-theme-color";
import { Titles } from "../titles";
import { metaLines } from "./utils";

export function Meta({
  manga,
  className,
}: {
  manga: MangaDetail;
  className?: string;
}) {
  const { titles, state, source, kind, country } = metaLines(manga);
  // `secondary` fills with a faint tint, which a glyph can't be read in.
  const tone = manga.status ? STATUS_COLOR[manga.status] : "secondary";
  const color = useThemeColor(SEMANTIC_COLOR[tone].token.fill);

  return (
    <View className={cn("items-start gap-2", className)}>
      {!!manga.author && (
        <View className="flex-row items-center gap-2">
          <Icon name={Icons.person} size={12} muted />
          <Typography type="body-sm" weight="medium">
            {manga.author}
          </Typography>
        </View>
      )}

      {!!state && (
        <View className="flex-row items-center gap-2">
          <Icon
            name={manga.status ? STATUS_ICON[manga.status] : Icons.calendar}
            size={12}
            color={color}
            muted={tone === "secondary"}
          />
          <Typography type="body-sm" muted>
            {state}
          </Typography>
        </View>
      )}

      {!!source && (
        <View className="flex-row items-center gap-2">
          {source.logo ? (
            <Image source={source.logo} className="size-3" aria-hidden />
          ) : (
            <Icon name={Icons.device} size={12} muted />
          )}
          <Typography type="body-sm" muted>
            {source.name}
          </Typography>
        </View>
      )}

      {!!kind && (
        <View className="flex-row items-center gap-2">
          <Icon name={Icons.tag} size={12} muted />
          <Typography type="body-sm" muted>
            {kind}
          </Typography>
        </View>
      )}

      {!!country && (
        <View className="flex-row items-center gap-2">
          <Icon name={Icons.country} size={12} muted />
          <Typography type="body-sm" muted>
            {country}
          </Typography>
        </View>
      )}

      <Titles titles={titles} />
    </View>
  );
}
