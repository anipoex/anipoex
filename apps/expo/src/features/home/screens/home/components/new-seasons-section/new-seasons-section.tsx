import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import { Frame } from "panelui-web/frame";
import { View } from "react-native";
import { LegendList } from "@/components/layout/legend-list";
import { useRailScroll } from "../../hooks/use-rail-scroll";
import { SectionActions } from "../section-actions";
import { useNewSeasons } from "./hooks/use-new-seasons";
import { SeasonItem } from "./season-item";

export interface NewSeasonsSectionProps {
  title: string;
}

/** Sequels the user's sources run on into; none, no section. */
export function NewSeasonsSection({ title }: NewSeasonsSectionProps) {
  const seasons = useNewSeasons();
  const { isAtLeast } = useBreakpoint();
  const { ref, scroll, edges$ } = useRailScroll();
  if (!seasons.length) return null;

  return (
    <Frame>
      <Frame.Header>
        <Frame.Title>{title}</Frame.Title>
        <SectionActions
          title={title}
          onScroll={isAtLeast("sm") ? scroll : undefined}
          edges$={edges$}
        />
      </Frame.Header>
      <Frame.Panel className="[--card-w:7rem] sm:[--card-w:7.75rem] lg:[--card-w:8.5rem]">
        <LegendList
          ref={ref}
          horizontal
          data={seasons}
          keyExtractor={(item) => String(item.id)}
          estimatedItemSize={124}
          recycleItems
          columnWrapperStyle={{ gap: 12 }}
          // The last card keeps the gap after it: 4 + 12 ends like the start.
          contentContainerClassName="py-4 ps-4 pe-1"
          // 2:3 cover + title lines (48) + one-line label (28) + py-4 (32).
          className="min-h-[calc(var(--card-w)*1.5+108px)] min-w-0"
          renderItem={({ item: { after, ...item } }) => (
            <View className="w-(--card-w)">
              <SeasonItem
                {...item}
                afterId={after.id}
                afterTitle={after.title}
              />
            </View>
          )}
        />
      </Frame.Panel>
    </Frame>
  );
}
