import { Popover } from "@base-ui/react/popover";
import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import type { ReactElement } from "react";
import { View } from "react-native";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { SEMANTIC_COLOR } from "@/components/ui/colors";
import { Icons } from "@/components/ui/icon";
import { SplitBadge } from "@/components/ui/split-badge";
import { UNLOADED } from "./constants";
import { useCommunity } from "./hooks/use-community";

export interface CommunityProps {
  /** None for a manga not on AniList: the cover stays a plain cover. */
  mangaId: number | null;
  /** The detail's request is in flight. */
  loading: boolean;
  /** Asks AniList again; none while a change to this manga waits to be sent. */
  onRetry?: () => void;
  /** The cover; spread `trigger` on it, empty when there are no figures. */
  children: (trigger: {
    onPress?: () => void;
    accessibilityHint?: string;
  }) => ReactElement;
}

/** The detail's request state, for what shows AniList's community. */
export type CommunityState = Pick<CommunityProps, "loading" | "onRetry">;

/** The cover opens a popover of what AniList's readers say. */
export function Community({
  mangaId,
  loading,
  onRetry,
  children,
}: CommunityProps) {
  const { stats, distribution, distributionLabel, complete } =
    useCommunity(mangaId);
  if (
    mangaId == null ||
    (complete && stats.length === 0 && distribution.length === 0)
  )
    return children({});

  return (
    <Popover.Root>
      {/* As the house Menu does: a Pressable takes the click as its press. */}
      <Popover.Trigger
        render={(props) =>
          children({ ...props, onPress: props.onClick as () => void })
        }
      />
      <Popover.Portal>
        <Popover.Positioner
          side="bottom"
          align="start"
          sideOffset={8}
          className="z-50 outline-none"
        >
          <Popover.Popup
            aria-label="Community"
            className="glass-sheet! max-h-(--available-height) w-80 origin-(--transform-origin) overflow-y-auto rounded-xl border p-4 shadow-lg transition-[opacity,scale] duration-150 ease-out outline-none data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none"
          >
            {complete ? (
              <Figures
                stats={stats}
                distribution={distribution}
                distributionLabel={distributionLabel}
              />
            ) : loading ? (
              <LoadingState />
            ) : (
              <EmptyState
                {...UNLOADED}
                actions={onRetry && [{ label: "Try again", onPress: onRetry }]}
              />
            )}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function Figures({
  stats,
  distribution,
  distributionLabel,
}: Omit<ReturnType<typeof useCommunity>, "complete">) {
  return (
    <View className="gap-4">
      {/* Two to a row, one at large text; a lone last tile takes the
              whole row. */}
      <View role="list" className="flex-row flex-wrap gap-4">
        {stats.map((stat) => (
          <View
            key={stat.label}
            role="listitem"
            aria-label={stat.spoken}
            className="grow basis-32 items-start gap-1"
          >
            {stat.badge ? (
              <View aria-hidden className="mb-0.5">
                <SplitBadge
                  segments={[{ ...stat.badge, icon: Icons[stat.badge.icon] }]}
                  solid
                />
              </View>
            ) : (
              <Typography type="body-sm" weight="semibold" aria-hidden>
                {stat.value}
              </Typography>
            )}
            <Typography type="body-sm" weight="medium" aria-hidden>
              {stat.label}
            </Typography>
            <Typography type="body-xs" muted aria-hidden>
              {stat.note}
            </Typography>
          </View>
        ))}
      </View>
      {distribution.length > 0 && (
        <View className="gap-2">
          <View
            role="img"
            aria-label={`Readers: ${distributionLabel}`}
            className="h-2 flex-row gap-0.5 overflow-hidden rounded-full"
          >
            {distribution.map((slice) => (
              <View
                key={slice.status}
                className={SEMANTIC_COLOR[slice.color].className.fill}
                style={{ flexGrow: slice.share, flexBasis: 0 }}
              />
            ))}
          </View>
          {/* The bar's label says it. */}
          <View aria-hidden className="flex-row flex-wrap gap-x-3 gap-y-1">
            {distribution.map((slice) => (
              <View
                key={slice.status}
                className="flex-row items-center gap-1.5"
              >
                <View
                  className={cn(
                    "size-2 rounded-full",
                    SEMANTIC_COLOR[slice.color].className.fill,
                  )}
                />
                <Typography type="body-xs" muted>
                  {slice.label} {slice.percent}
                </Typography>
              </View>
            ))}
          </View>
        </View>
      )}
    </View>
  );
}
