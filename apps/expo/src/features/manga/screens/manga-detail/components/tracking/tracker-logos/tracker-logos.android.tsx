import { Box, Row } from "@expo/ui/jetpack-compose";
import {
  align,
  alpha,
  background,
  clip,
  offset,
  padding,
  Shapes,
  semantics,
  size,
} from "@expo/ui/jetpack-compose/modifiers";
import { useValue } from "@legendapp/state/react";
import { memo } from "react";
import { Image } from "@/components/native/jetpack-compose/image";
import { Icon, Icons } from "@/components/ui/icon";
import { anilistIdOf } from "@/features/manga/utils/manga-key";
import { anilist } from "@/features/trackers/definitions";
import { trackers } from "@/features/trackers/registry";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { useThemeColor } from "@/hooks/use-theme-color";
import { LOGO, MARK, MARK_ICON, MARK_OFFSET, RING } from "./constants";
import type { LogoProps, TrackerLogosProps } from "./tracker-logos";
import { kindOf, markOf, standingLabel } from "./utils/standing";

const Logo = memo(function Logo({ mangaKey, tracker }: LogoProps) {
  const kind = useValue(() => kindOf(mangaKey, tracker));
  const mark = markOf(kind) ?? "warning";
  // The theme's red: M3's `error` is a pink in dark mode.
  const [fill, glyph] = useThemeColor([mark, `${mark}-solid-foreground`]);
  const m3 = useThemeM3Colors();
  const { logo } = tracker ?? anilist;
  if (!kind || !logo) return null;

  return (
    <Box modifiers={[size(LOGO, LOGO)]}>
      <Image
        source={logo}
        transition={0}
        modifiers={[
          size(LOGO, LOGO),
          alpha(kind === "signed-out" ? 0.5 : 1),
          clip(Shapes.RoundedCorner(4)),
        ]}
      />
      {markOf(kind) && (
        <Box
          contentAlignment="center"
          modifiers={[
            align("bottomEnd"),
            offset(MARK_OFFSET + RING, MARK_OFFSET + RING),
            size(MARK + 2 * RING, MARK + 2 * RING),
            clip(Shapes.Circle),
            background(m3.surfaceContainerHigh),
            padding(RING, RING, RING, RING),
            clip(Shapes.Circle),
            background(fill),
          ]}
        >
          <Icon name={MARK_ICON[mark]} size={10} color={glyph} />
        </Box>
      )}
    </Box>
  );
});

export function TrackerLogos({ mangaKey }: TrackerLogosProps) {
  const label = useValue(() => standingLabel(mangaKey));

  return (
    <Row
      verticalAlignment="center"
      horizontalArrangement={{ spacedBy: 6 }}
      modifiers={[semantics({ contentDescription: label })]}
    >
      {anilistIdOf(mangaKey) == null ? (
        <Icon name={Icons.device} size={LOGO} color="inherit" />
      ) : (
        <Logo mangaKey={mangaKey} />
      )}
      {trackers.map((tracker) => (
        <Logo key={tracker.id} mangaKey={mangaKey} tracker={tracker} />
      ))}
    </Row>
  );
}
