import { Skeleton } from "panelui-native/components/skeleton";
import { cn } from "panelui-native/utils/cn";
import { Frame } from "panelui-web/frame";
import { View } from "react-native";
import { SECTIONS, type SectionId } from "@/features/home/constants";
import { COVER_ROUNDED } from "@/features/manga/components/manga-card";

export interface SectionPlaceholderProps {
  id: SectionId;
}

/** A section's frame with covers pulsing in it, while Home loads. */
export function SectionPlaceholder({ id }: SectionPlaceholderProps) {
  const { title, kind } = SECTIONS[id];
  const wide = kind === "read-next";

  return (
    <Frame>
      <Frame.Header>
        <Frame.Title>{title}</Frame.Title>
      </Frame.Header>
      <Frame.Panel>
        <View className="flex-row gap-3 overflow-hidden p-4">
          {kind === "reading" ? (
            <Skeleton
              label={`Loading ${title}`}
              className="h-20 flex-1 rounded-xl"
            />
          ) : (
            (wide ? [0, 1, 2] : [0, 1, 2, 3, 4, 5]).map((i) => (
              <Skeleton
                key={i}
                label={i === 0 ? `Loading ${title}` : undefined}
                className={
                  wide
                    ? "h-42 w-80 shrink-0 rounded-2xl"
                    : cn("aspect-2/3 w-28", COVER_ROUNDED)
                }
              />
            ))
          )}
        </View>
      </Frame.Panel>
    </Frame>
  );
}
