import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { Image, View } from "react-native";
import { Badge } from "@/components/ui/badge";
import { Icon, Icons } from "@/components/ui/icon";
import { STATUS_COLOR } from "@/features/manga/components/manga-card/constants";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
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
          {manga.status ? (
            <View className="w-3 items-center">
              <Badge color={STATUS_COLOR[manga.status]} />
            </View>
          ) : (
            <Icon name={Icons.calendar} size={12} muted />
          )}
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
