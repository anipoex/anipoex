import { useValue } from "@legendapp/state/react";
import { cn } from "panelui-native/utils/cn";
import { Checkbox } from "panelui-web/checkbox";
import { View } from "react-native";
import { select$ } from "@/features/manga/state/select-mode";
import type { MangaKey } from "@/features/manga/utils/manga-key";

export interface SelectMarkProps {
  id: MangaKey;
  /** What a screen reader calls the card's checkbox. */
  label?: string;
  /**
   * The card's test ID, on the one node TalkBack keeps in select mode.
   * @platform android
   */
  testID?: string;
}

/**
 * A card's pick in select mode, over its cover: only this redraws when the
 * selection changes, not the card.
 */
export function SelectMark({ id, label }: SelectMarkProps) {
  const selected = useValue(() => !!select$.ids[id].get());

  return (
    <View
      // The card's press toggles: a click on the box falls through to it.
      // Inset: the cover clips anything drawn past its edge.
      className={cn(
        "inset-ring-primary pointer-events-none absolute inset-0 rounded-[inherit]",
        selected && "inset-ring-3",
      )}
    >
      {/* Focus and the name are here; its Space click bubbles to the card. */}
      <Checkbox
        checked={selected}
        label={label}
        size="lg"
        // As on Android: a white box on a dark backing shows on any cover.
        className="absolute top-2 left-2 border-2 shadow-sm not-data-checked:border-white! not-data-checked:bg-black/40!"
      />
    </View>
  );
}
