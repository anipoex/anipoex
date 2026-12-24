import { HStack, ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityElement,
  accessibilityLabel,
  background,
  clipShape,
  font,
  frame,
  offset,
  opacity,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useValue } from "@legendapp/state/react";
import { memo } from "react";
import { Image } from "@/components/native/swift-ui/image";
import { Icon, Icons } from "@/components/ui/icon";
import { anilistIdOf } from "@/features/manga/utils/manga-key";
import { anilist } from "@/features/trackers/definitions";
import { trackers } from "@/features/trackers/registry";
import { useThemeColor } from "@/hooks/use-theme-color";
import { LOGO, MARK, MARK_ICON, MARK_OFFSET, RING } from "./constants";
import type { LogoProps, TrackerLogosProps } from "./tracker-logos";
import { kindOf, markOf, standingLabel } from "./utils/standing";

const Logo = memo(function Logo({ mangaKey, tracker }: LogoProps) {
  const kind = useValue(() => kindOf(mangaKey, tracker));
  const mark = markOf(kind) ?? "warning";
  const [fill, glyph, card] = useThemeColor([
    mark,
    `${mark}-solid-foreground`,
    "card",
  ]);
  const { logo } = tracker ?? anilist;
  if (!kind || !logo) return null;

  return (
    <ZStack alignment="bottomTrailing">
      <Image
        source={logo}
        transition={0}
        modifiers={[
          frame({ width: LOGO, height: LOGO }),
          clipShape("roundedRectangle", 4),
          opacity(kind === "signed-out" ? 0.5 : 1),
        ]}
      />
      {markOf(kind) && (
        <HStack
          modifiers={[
            frame({ width: MARK, height: MARK }),
            background(fill, shapes.circle()),
            padding({ all: RING }),
            background(card, shapes.circle()),
            offset({ x: MARK_OFFSET + RING, y: MARK_OFFSET + RING }),
          ]}
        >
          <Icon
            name={MARK_ICON[mark]}
            size={7}
            color={glyph}
            modifiers={[font({ size: 7, weight: "heavy" })]}
          />
        </HStack>
      )}
    </ZStack>
  );
});

export function TrackerLogos({ mangaKey }: TrackerLogosProps) {
  const label = useValue(() => standingLabel(mangaKey));

  return (
    <HStack
      spacing={6}
      modifiers={[accessibilityElement("ignore"), accessibilityLabel(label)]}
    >
      {anilistIdOf(mangaKey) == null ? (
        <Icon name={Icons.device} size={16} color="inherit" />
      ) : (
        <Logo mangaKey={mangaKey} />
      )}
      {trackers.map((tracker) => (
        <Logo key={tracker.id} mangaKey={mangaKey} tracker={tracker} />
      ))}
    </HStack>
  );
}
