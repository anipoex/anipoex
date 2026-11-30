import type { Observable } from "@legendapp/state";
import { For, useValue } from "@legendapp/state/react";
import { Image } from "expo-image";
import { router, usePathname } from "expo-router";
import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { Button } from "panelui-web/button";
import { memo } from "react";
import { Pressable, View } from "react-native";
import { PRESS } from "@/components/ui/press";
import { Progress } from "@/components/ui/progress";
import { MarkRail } from "@/features/manga/components/mark-rail";
import {
  sourceListHref,
  sourceListMangaId,
} from "@/features/manga/utils/source-list-href";
import { type ScanView, scanStops, scanViews$ } from "../../state/scan-views";
import { select$ } from "../../state/select-mode";

const DETAIL = /^\/manga\/\d+$/;

/**
 * The running scans over every screen, each hidden while its manga's source
 * list is open; a tap opens that list over the manga's detail, or Activity for
 * the Reading scan.
 */
export function ScanFloat() {
  const pathname = usePathname();
  const covered = sourceListMangaId(pathname);
  const selecting = useValue(select$.active);
  const open = (mangaId: number) => {
    const detail = `/manga/${mangaId}` as const;
    if (pathname !== detail) router.navigate(detail);
    router.push(sourceListHref(mangaId));
  };
  // Activity lists every running scan itself.
  if (pathname === "/settings/activity") return null;

  return (
    <View
      pointerEvents="box-none"
      // Clears the dock, below lg the detail's floating Continue, and the
      // manga list's select toolbar.
      className={cn(
        "gutters px-gx pb-gb absolute inset-0 items-center justify-end gap-2",
        DETAIL.test(pathname) && "max-lg:pb-[calc(var(--spacing-gb)+3.5rem)]",
        // `!`: cn keeps pb-gb beside it, a spacing it doesn't see as padding.
        selecting && "pb-(--select-bar-room)!",
      )}
    >
      <For
        each={scanViews$}
        item={ScanCard}
        itemProps={{ onOpen: open, covered }}
      />
    </View>
  );
}

const ScanCard = memo(function ScanCard({
  item$,
  onOpen,
  covered,
}: {
  item$: Observable<ScanView>;
  onOpen: (mangaId: number) => void;
  /** The manga whose source list is open: its views hide under it. */
  covered: number | null;
}) {
  const view = useValue(item$);
  const hidden = view?.mangaId === covered;
  if (!view || hidden) return null;
  const { library } = view;

  return (
    // Stop sits over the card, not in it: a button can't hold another.
    <View className="w-full max-w-sm">
      <Pressable
        onPress={() =>
          library
            ? router.push("/settings/activity?filter=scans")
            : onOpen(view.mangaId)
        }
        accessibilityRole="button"
        accessibilityLabel={`${view.name}, ${view.status}, ${library ? "show activity" : "show sources"}`}
        className={cn(
          PRESS,
          "glass-chrome hover:glass-muted flex-row gap-3 rounded-2xl border p-3 text-start shadow-lg",
        )}
      >
        <Image
          source={view.cover}
          contentFit="cover"
          className="aspect-2/3 w-12 rounded-sm"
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
          <View className="pe-17">
            <Progress
              label={view.status}
              value={view.progress ?? 0}
              maxValue={1}
              indeterminate={view.progress === null}
              size="sm"
            />
          </View>
        </View>
      </Pressable>
      <Button
        variant="destructive"
        size="sm"
        className="absolute inset-e-3 bottom-3"
        aria-label={
          library ? "Stop Reading scan" : `Stop scanning ${view.name}`
        }
        onClick={() =>
          scanStops.get(library ? "library" : String(view.mangaId))?.()
        }
      >
        Stop
      </Button>
    </View>
  );
});
