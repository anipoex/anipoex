import { Skeleton } from "panelui-native/components/skeleton";
import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { Button } from "panelui-web/button";
import { View } from "react-native";
import { LegendList } from "@/components/layout/legend-list";
import { Menu } from "@/components/ui/menu";
import { COVER_ROUNDED } from "@/features/manga/components/manga-card";
import { COVER } from "../../constants";
import type { RailProps } from "../rail";
import { RailCard } from "../rail-card";
import { useRail } from "./hooks/use-rail";

// Cover, two title lines and the label badge.
const RAIL_HEIGHT = COVER.height + 72;

/** A skeleton while the first page loads, then the cards and a More card. */
export function RailContent({ mangaKey, source, actions }: RailProps) {
  const { rail, items, notice, menu, loadMore, retry } = useRail(
    mangaKey,
    source.id,
    actions,
  );
  if (!rail) return null;

  if (rail.status === "loading")
    return (
      <View className="flex-row gap-2.5 px-4 pb-3">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton
            key={i}
            style={{ width: COVER.width }}
            className={cn("aspect-2/3", COVER_ROUNDED)}
          />
        ))}
      </View>
    );

  return (
    <View className="gap-2">
      {items.length > 0 && (
        // A horizontal list in the sheet's vertical one, as in LegendList's
        // media rails.
        <LegendList
          horizontal
          data={items}
          keyExtractor={(item) => item.manga.url}
          estimatedItemSize={COVER.width}
          recycleItems
          onEndReached={loadMore}
          columnWrapperStyle={{ gap: 10 }}
          // The last card keeps the gap after it: 6 + 10 ends like the start.
          contentContainerClassName="ps-4 pe-1.5"
          // More ends like a card, with the gap after it.
          ListFooterComponentClassName="pe-2.5"
          className="min-w-0"
          style={{ minHeight: RAIL_HEIGHT }}
          renderItem={({ item, index }) => (
            <View className="flex-row gap-2.5">
              <Menu items={menu(item)}>
                {/* `onPress` marks a pressable: the menu hands it its click
                    as onPress. */}
                <RailCard
                  item={item}
                  headers={source.headers}
                  onPress={undefined}
                />
              </Menu>
              {item.current && index === 0 && items.length > 1 && (
                <View
                  role="separator"
                  aria-orientation="vertical"
                  className="bg-border w-px"
                  style={{ height: COVER.height }}
                />
              )}
            </View>
          )}
          ListFooterComponent={
            rail.hasNextPage || rail.loadingMore ? (
              <Button
                variant="secondary"
                loading={rail.loadingMore}
                onClick={loadMore}
                className={cn("aspect-2/3 h-auto text-xs", COVER_ROUNDED)}
                style={{ width: COVER.width }}
              >
                More
              </Button>
            ) : undefined
          }
        />
      )}
      {notice === "error" ? (
        <View className="flex-row items-center gap-2 px-4 pb-4">
          <Typography type="body-sm" className="text-destructive flex-1">
            Couldn't search
          </Typography>
          <Button variant="ghost" size="sm" onClick={retry}>
            Retry
          </Button>
        </View>
      ) : notice === "empty" ? (
        <Typography type="body-sm" muted className="px-4 pb-4">
          No results
        </Typography>
      ) : null}
    </View>
  );
}
