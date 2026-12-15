import { Skeleton } from "panelui-native/components/skeleton";
import { cn } from "panelui-native/utils/cn";
import { View } from "react-native";
import { lineCount, range } from "./utils";

export interface RowsSkeletonProps {
  /** What loads, said once for the whole area. */
  label: string;
  rows?: number;
  /** The first row stands for a thread's opening post: more lines. */
  post?: boolean;
}

/** Avatar-and-text rows shaped like a thread list or comments while they load. */
export function RowsSkeleton({ label, rows = 3, post }: RowsSkeletonProps) {
  return (
    <View className="gap-5 p-4">
      {range(rows).map((row) => {
        const lines = lineCount(row, post);
        return (
          <View key={row} className="flex-row gap-3">
            <Skeleton
              label={row === 0 ? label : undefined}
              className="size-8 rounded-full"
            />
            <View className="flex-1 gap-2 pt-1">
              <Skeleton className="h-3 w-2/5 rounded-sm" />
              {range(lines).map((line) => (
                <Skeleton
                  key={line}
                  className={cn(
                    "h-3 rounded-sm",
                    line === lines - 1 ? "w-3/5" : "w-full",
                  )}
                />
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}
