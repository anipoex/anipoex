import { Skeleton } from "panelui-native/components/skeleton";
import { View } from "react-native";
import { RNHostView } from "@/components/ui/host";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import type { RowsSkeletonProps } from "./rows-skeleton";
import { lineCount, range } from "./utils";

/** The web skeleton, hosted: Compose has no repeating animation here. */
export function RowsSkeleton({ label, rows = 3, post }: RowsSkeletonProps) {
  const m3 = useThemeM3Colors();
  const fill = { backgroundColor: m3.surfaceContainerHighest };
  return (
    <RNHostView matchContents>
      <View className="gap-5 p-4">
        {range(rows).map((row) => {
          const lines = lineCount(row, post);
          return (
            <View key={row} className="flex-row gap-3">
              <Skeleton
                label={row === 0 ? label : undefined}
                className="size-8 rounded-full"
                style={fill}
              />
              <View className="flex-1 gap-2 pt-1">
                <Skeleton className="h-3 w-2/5 rounded-sm" style={fill} />
                {range(lines).map((line) => (
                  <Skeleton
                    key={line}
                    className="h-3 rounded-sm"
                    style={[
                      fill,
                      { width: line === lines - 1 ? "60%" : "100%" },
                    ]}
                  />
                ))}
              </View>
            </View>
          );
        })}
      </View>
    </RNHostView>
  );
}
