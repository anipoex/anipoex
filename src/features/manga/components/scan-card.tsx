import { useValue } from "@legendapp/state/react";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { Pressable, View } from "react-native";
import { PRESS } from "@/components/ui/press";
import { Progress } from "@/components/ui/progress";
import { MarkRail } from "@/features/manga/components/mark-rail";
import { scanViews$ } from "../state/scan-views";
import { mangaKey } from "../utils/manga-key";
import { sourceListHref } from "../utils/source-list-href";

/**
 * A running scan's view, for its progress toast: a tap opens the manga's
 * source list over its detail, or Activity for the Reading scan.
 */
export function ScanCard({ viewKey }: { viewKey: string }) {
  const view = useValue(scanViews$[viewKey]);
  if (!view) return null;
  const { library } = view;
  // The source list puts the detail under itself when it isn't there.
  const open = () =>
    router.push(
      library
        ? "/activity?filter=scans"
        : sourceListHref(mangaKey("anilist", view.mangaId)),
    );

  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`${view.name}, ${view.status}, ${library ? "show activity" : "show sources"}`}
      className={cn(PRESS, "flex-row gap-3 rounded-sm text-start")}
    >
      <Image
        source={view.cover}
        contentFit="cover"
        className="aspect-2/3 w-12 self-start rounded-sm"
      />
      <View className="min-w-0 flex-1 gap-2">
        {library && (
          <Typography type="body-xs" muted>
            {`Manga ${library.index} of ${library.total} · ${library.newSoFar} with new chapters`}
          </Typography>
        )}
        {library?.finishing && (
          <Typography type="body-xs" muted>
            {library.finishing}
          </Typography>
        )}
        <Typography type="small" numberOfLines={1}>
          {view.name}
        </Typography>
        {view.marks.length > 0 && <MarkRail marks={view.marks} />}
        <Progress
          label={view.status}
          value={view.progress ?? 0}
          maxValue={1}
          indeterminate={view.progress === null}
          size="sm"
        />
      </View>
    </Pressable>
  );
}
