import type { Observable } from "@legendapp/state";
import { Typography } from "panelui-native/components/typography";
import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import { cn } from "panelui-native/utils/cn";
import { Badge } from "panelui-web/badge";
import { ScrollView, View } from "react-native";
import { MangaCard } from "@/features/manga/components/manga-card";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import type { Continue$ } from "../../hooks/use-continue";
import { coverCard } from "../../utils/cover-card";
import { Community, type CommunityState } from "../community";
import { Meta } from "../meta";
import { metaLines } from "../meta/utils";
import { SeasonCard } from "../season-card";
import { Synopsis } from "../synopsis";
import { Titles } from "../titles";
import { Tracking } from "../tracking";
import { useTitleOut } from "./hooks/use-title-out";

export interface DetailHeaderProps {
  manga: MangaDetail;
  /** The cover opens the community figures. */
  community: CommunityState;
  /**
   * Shown before iOS 26, which floats it in the tab bar.
   * @platform ios
   */
  continue$: Continue$;
  /**
   * Opens `continue$`'s action.
   * @platform ios
   */
  onContinue: () => void;
  /**
   * Set while the title is scrolled away, for the header to show it.
   * @platform web
   */
  titleOut$?: Observable<boolean>;
}

/** Everything above the chapters. */
export function DetailHeader({
  manga,
  community,
  titleOut$,
}: DetailHeaderProps) {
  const wide = useBreakpoint().isAtLeast("lg");
  const titleRef = useTitleOut(titleOut$);
  const title = manga.title?.userPreferred;
  const { titles } = metaLines(manga);

  const heading = (
    <View ref={titleRef}>
      <Typography type="h1" numberOfLines={wide ? undefined : 3}>
        {title}
      </Typography>
    </View>
  );

  if (wide)
    return (
      // Beside the side column: 16px from it, the screen's gutter on the right.
      <View className="gutters pt-gt pr-gx gap-6 pb-6 pl-4">
        <View className="gap-2">
          {heading}
          <Titles titles={titles} wrap />
        </View>
        <Synopsis text={manga.description} />
      </View>
    );

  return (
    <View className="gutters pt-gt">
      <View className="gutters px-gx flex-row items-end gap-4">
        <View className="w-36">
          <Community mangaId={manga.local ? null : manga.id} {...community}>
            {(trigger) => (
              <MangaCard
                cover={manga.coverImage?.large}
                coverThumb={manga.coverImage?.medium}
                coverColor={manga.coverImage?.color}
                {...coverCard(manga)}
                testID="manga-detail-cover"
                titlePosition="over"
                tilt
                {...trigger}
              />
            )}
          </Community>
        </View>
        <View className="flex-1 gap-3">
          {heading}
          <Meta manga={manga} />
        </View>
      </View>

      {!!manga.genres?.length && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="gutters px-gx flex-row gap-2 py-6">
            {manga.genres.map((g) => (
              <Badge key={g} variant="secondary" size="sm">
                {g}
              </Badge>
            ))}
          </View>
        </ScrollView>
      )}

      <View
        className={cn(
          "gutters px-gx gap-6 pb-6",
          !manga.genres?.length && "pt-6",
        )}
      >
        <Tracking manga={manga} />
        <SeasonCard manga={manga} />
        <Synopsis text={manga.description} />
      </View>
    </View>
  );
}
