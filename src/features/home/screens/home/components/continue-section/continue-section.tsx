import { Image } from "expo-image";
import { Typography } from "panelui-native/components/typography";
import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { memo } from "react";
import { View } from "react-native";
import { LegendList } from "@/components/layout/legend-list";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { ContextMenu } from "@/components/ui/menu";
import { Progress } from "@/components/ui/progress";
import type { ContinueItem } from "@/features/home/utils/continue-items";
import type { MangaKey } from "@/features/manga/utils/manga-key";
import { useRailScroll } from "../../hooks/use-rail-scroll";
import { SectionActions } from "../section-actions";
import { useContinueActions } from "./hooks/use-continue-actions";
import { useContinueMedia } from "./hooks/use-continue-media";

export interface ContinueSectionProps {
  title: string;
  items: ContinueItem[];
}

export function ContinueSection({ title, items }: ContinueSectionProps) {
  const { isAtLeast } = useBreakpoint();
  const { ref, scroll, edges$ } = useRailScroll();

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
      <Frame.Panel>
        <LegendList
          ref={ref}
          horizontal
          data={items}
          keyExtractor={(item) => item.key}
          estimatedItemSize={280}
          recycleItems
          columnWrapperStyle={{ gap: 12 }}
          // The last card keeps the gap after it: 4 + 12 ends like the start.
          contentContainerClassName="py-4 ps-4 pe-1"
          className="min-h-32.5 min-w-0"
          renderItem={({ item }) => (
            // Fixed, so every card in the row lines up: two title lines fit.
            <View className="h-24.5 w-70">
              <ContinueCard
                mangaKey={item.key}
                unread={item.unread}
                chapterId={item.next?.id}
                chapterNumber={item.next?.number}
              />
            </View>
          )}
        />
      </Frame.Panel>
    </Frame>
  );
}

/** Title, cover and progress from the cache, so a save in the reader shows. */
const ContinueCard = memo(function ContinueCard({
  mangaKey,
  unread,
  chapterId,
  chapterNumber,
}: {
  mangaKey: MangaKey;
  unread: number;
  chapterId?: string;
  chapterNumber?: number;
}) {
  const { open, icon, menu } = useContinueActions(
    mangaKey,
    chapterId,
    chapterNumber,
  );
  const data = useContinueMedia(mangaKey);
  const read = data.mediaListEntry?.progress ?? 0;
  const title = data.title?.userPreferred ?? "";

  return (
    <ContextMenu items={menu}>
      <Button
        aria-label={
          chapterId === undefined
            ? `${title}: ${unread} new, open details`
            : `${title}: read chapter ${chapterNumber}, ${unread} new`
        }
        onClick={open}
        variant="secondary"
        className="h-auto gap-2.5 p-2.5"
      >
        <View>
          <Image
            source={data.coverImage?.medium}
            contentFit="cover"
            className="aspect-2/3 w-13 rounded-sm"
            style={{
              backgroundColor: data.coverImage?.color ?? undefined,
            }}
          />
          <View className="absolute inset-0 items-center justify-center">
            <View className="size-6 items-center justify-center rounded-full bg-black/55">
              <Icon name={icon} size={12} className="text-white" />
            </View>
          </View>
        </View>
        <View className="min-w-0 flex-1 gap-2">
          <Typography type="small" weight="semibold" numberOfLines={1}>
            {title}
          </Typography>
          <View className="flex-row items-center gap-1.5">
            <Typography type="body-xs" muted>
              Read
            </Typography>
            <Badge>c.{read}</Badge>
            {unread > 0 && <Badge color="primary">+{unread}</Badge>}
          </View>
          <Progress value={read} maxValue={read + unread} size="sm" />
        </View>
      </Button>
    </ContextMenu>
  );
});
