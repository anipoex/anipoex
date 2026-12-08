import { Column, LazyRow } from "@expo/ui/jetpack-compose";
import { GUTTER } from "@/components/native/constants";
import { SectionHeader } from "@/components/native/jetpack-compose/section-header";
import { useNewSeasons } from "./hooks/use-new-seasons";
import type { NewSeasonsSectionProps } from "./new-seasons-section";
import { SeasonItem } from "./season-item";

const CARD_WIDTH = 112;

/** An uncontained row of covers, as the other rails. */
export function NewSeasonsSection({ title }: NewSeasonsSectionProps) {
  const seasons = useNewSeasons();
  if (!seasons.length) return null;

  return (
    <Column>
      <SectionHeader title={title} />
      <LazyRow
        horizontalArrangement={{ spacedBy: 8 }}
        contentPadding={{ start: GUTTER, end: GUTTER }}
      >
        <LazyRow.Items
          data={seasons}
          keyExtractor={(item) => String(item.id)}
          estimatedItemSize={CARD_WIDTH}
        >
          {({ item: { after, ...item } }) => (
            <SeasonItem
              {...item}
              afterId={after.id}
              afterTitle={after.title}
              width={CARD_WIDTH}
            />
          )}
        </LazyRow.Items>
      </LazyRow>
    </Column>
  );
}
