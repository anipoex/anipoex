import { useValue } from "@legendapp/state/react";
import { Image } from "expo-image";
import { cn } from "panelui-native/utils/cn";
import { memo } from "react";
import { View } from "react-native";
import { Icon, Icons } from "@/components/ui/icon";
import { anilistIdOf, type MangaKey } from "@/features/manga/utils/manga-key";
import { anilist } from "@/features/trackers/definitions";
import { trackers } from "@/features/trackers/registry";
import type { Tracker } from "@/features/trackers/tracker";
import { MARK_ICON } from "./constants";
import { kindOf, markOf, standingLabel } from "./utils/standing";

const MARK = {
  warning: "bg-warning text-warning-solid-foreground",
  destructive: "bg-destructive text-destructive-solid-foreground",
};

export interface TrackerLogosProps {
  mangaKey: MangaKey;
}

export interface LogoProps extends TrackerLogosProps {
  /** None for AniList. */
  tracker?: Tracker;
}

const Logo = memo(function Logo({ mangaKey, tracker }: LogoProps) {
  const kind = useValue(() => kindOf(mangaKey, tracker));
  if (!kind) return null;
  const mark = markOf(kind);

  return (
    <View>
      <Image
        source={(tracker ?? anilist).logo}
        className={cn("size-5 rounded", kind === "signed-out" && "opacity-50")}
      />
      {mark && (
        <View
          className={cn(
            "ring-background absolute -right-1 -bottom-1 size-3 items-center justify-center rounded-full ring-1",
            MARK[mark],
          )}
        >
          <Icon name={MARK_ICON[mark]} size={10} />
        </View>
      )}
    </View>
  );
});

/** Where the manga is tracked, each logo marked when a save isn't there. */
export function TrackerLogos({ mangaKey }: TrackerLogosProps) {
  const label = useValue(() => standingLabel(mangaKey));

  return (
    <View role="img" aria-label={label} className="flex-row gap-1.5">
      {anilistIdOf(mangaKey) == null ? (
        <View className="size-5 items-center justify-center">
          <Icon name={Icons.device} size={16} />
        </View>
      ) : (
        <Logo mangaKey={mangaKey} />
      )}
      {trackers.map((tracker) => (
        <Logo key={tracker.id} mangaKey={mangaKey} tracker={tracker} />
      ))}
    </View>
  );
}
