import { Typography } from "panelui-native/components/typography";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { PRESS } from "@/components/ui/press";

/** Tells what the book is about, short enough to leave the page scannable. */
const COLLAPSED_LINES = 3;

/**
 * CSS can't transition to `height: auto`, so both heights are measured. "more"
 * sits on the last line, as on iOS.
 */
export function Synopsis({ text }: { text: string | undefined }) {
  const [expanded, setExpanded] = useState(false);
  const [collapsedHeight, setCollapsedHeight] = useState<number>();
  const [fullHeight, setFullHeight] = useState<number>();

  if (!text) return null;

  return (
    <Pressable className={PRESS} onPress={() => setExpanded((e) => !e)}>
      <View>
        <View
          className="ease-sheet overflow-hidden transition-[height] duration-300 motion-reduce:transition-none"
          style={{
            height:
              collapsedHeight && (expanded ? fullHeight : collapsedHeight),
          }}
        >
          {/* First layout (clamped) gives the collapsed height, the next the
              full one. */}
          <View
            onLayout={({ nativeEvent: { layout } }) =>
              collapsedHeight == null
                ? setCollapsedHeight(layout.height)
                : setFullHeight(layout.height)
            }
          >
            <Typography
              muted
              numberOfLines={
                collapsedHeight == null ? COLLAPSED_LINES : undefined
              }
            >
              {text}
            </Typography>
          </View>
        </View>
        <Typography
          aria-hidden
          weight="medium"
          className="bg-background text-primary absolute right-0 bottom-0 pl-6 transition-opacity duration-300"
          style={{ opacity: expanded ? 0 : 1 }}
        >
          more
        </Typography>
      </View>
    </Pressable>
  );
}
