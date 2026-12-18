import { Typography } from "panelui-native/components/typography";
import { Badge } from "panelui-web/badge";
import { Image, View } from "react-native";
import { Icon, type IconName, Icons } from "@/components/ui/icon";
import { MangaCard } from "@/features/manga/components/manga-card";
import { coverCard } from "../utils/cover-card";
import { Community } from "./community";
import { ContinueButton } from "./continue-button";
import type { DetailListProps } from "./detail-list";
import { metaLines } from "./meta/utils";
import { SeasonCard } from "./season-card";
import { Tracking } from "./tracking";

/** The desktop side column beside the chapters: cover, actions, facts. */
export function DetailSidebar({
  manga,
  continue$,
  onContinue,
  community,
}: Pick<DetailListProps, "manga" | "continue$" | "onContinue" | "community">) {
  const { state, source, kind, country } = metaLines(manga);
  const facts: [IconName, string, React.ReactNode][] = [
    [Icons.person, "Author", manga.author],
    [Icons.calendar, "Status", state],
    [
      source?.logo ? Icons.website : Icons.device,
      "Source",
      source && (
        <View className="flex-row items-center gap-2">
          {!!source.logo && (
            <Image source={source.logo} className="size-3.5" aria-hidden />
          )}
          <Typography type="body-sm">{source.name}</Typography>
        </View>
      ),
    ],
    [Icons.tag, "Format", kind],
    [Icons.country, "Country", country],
    ["book-open", "Chapters", manga.chapters],
  ];
  const shown = facts.filter(([, , value]) => !!value);

  return (
    <View className="gap-6">
      <Community mangaId={manga.local ? null : manga.id} {...community}>
        {(trigger) => (
          <MangaCard
            cover={manga.coverImage?.extraLarge ?? manga.coverImage?.large}
            coverThumb={manga.coverImage?.medium}
            coverColor={manga.coverImage?.color}
            {...coverCard(manga)}
            testID="manga-detail-cover"
            titlePosition="over"
            style={{ width: "100%" }}
            tilt
            {...trigger}
          />
        )}
      </Community>
      <ContinueButton continue$={continue$} onPress={onContinue} />
      <Tracking manga={manga} />
      <SeasonCard manga={manga} />
      <View
        role="list"
        className="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-6"
      >
        {shown.map(([icon, label, value]) => (
          <View key={label} role="listitem" className="contents">
            <View className="flex-row items-center gap-2">
              <Icon name={icon} size={14} muted />
              <Typography type="body-sm" muted>
                {label}
              </Typography>
            </View>
            {typeof value === "object" ? (
              value
            ) : (
              <Typography type="body-sm">{value}</Typography>
            )}
          </View>
        ))}
      </View>
      {!!manga.genres?.length && (
        <View className="flex-row flex-wrap gap-2">
          {manga.genres.map((g) => (
            <Badge key={g} variant="secondary" size="sm">
              {g}
            </Badge>
          ))}
        </View>
      )}
    </View>
  );
}
