import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { Frame } from "panelui-web/frame";
import { View } from "react-native";
import { EmptyState } from "@/components/blocks/empty-state";
import { LoadingState } from "@/components/blocks/loading-state";
import { SEMANTIC_COLOR } from "@/components/ui/colors";
import { Icon, Icons } from "@/components/ui/icon";
import { SplitBadge } from "@/components/ui/split-badge";
import { UNLOADED } from "./constants";
import { useCommunity } from "./hooks/use-community";
import { forumUrl } from "./utils";

export interface CommunityProps {
  mangaId: number;
  /** The detail's request is in flight. */
  loading: boolean;
  /** Asks AniList again; none while a change to this manga waits to be sent. */
  onRetry?: () => void;
}

/** What AniList's readers say: figures, how they file it, reviews, threads. */
export function Community({ mangaId, loading, onRetry }: CommunityProps) {
  const { stats, distribution, distributionLabel, reviews, complete } =
    useCommunity(mangaId);
  if (!complete)
    return loading ? (
      <LoadingState />
    ) : (
      <EmptyState
        {...UNLOADED}
        actions={onRetry && [{ label: "Try again", onPress: onRetry }]}
      />
    );

  return (
    <Frame>
      <Frame.Panel>
        {(stats.length > 0 || distribution.length > 0) && (
          <View className="gap-4 p-4">
            {/* Two to a row on a phone, four on a desktop, one at large
                text; a lone last tile takes the whole row. */}
            <View role="list" className="flex-row flex-wrap gap-4">
              {stats.map((stat) => (
                <View
                  key={stat.label}
                  role="listitem"
                  aria-label={stat.spoken}
                  className="grow basis-32 items-start gap-1"
                >
                  {stat.badge ? (
                    <SplitBadge
                      segments={[
                        { ...stat.badge, icon: Icons[stat.badge.icon] },
                      ]}
                      solid
                      className="mb-0.5"
                    />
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
                <View
                  aria-hidden
                  className="flex-row flex-wrap gap-x-3 gap-y-1"
                >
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
        )}
        <Frame.Section title="Reviews">
          {reviews.length ? (
            reviews.map((review) => (
              <Frame.Row
                key={review.id}
                href={review.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${review.spoken}, opens on AniList`}
              >
                <Frame.Content>
                  <Frame.Title as="p">
                    {review.author} · {review.score}/100 · {review.votes}{" "}
                    helpful
                  </Frame.Title>
                  <Frame.Description className="whitespace-normal!">
                    {review.summary}
                  </Frame.Description>
                  <Frame.Description className="text-primary">
                    Read on AniList
                  </Frame.Description>
                </Frame.Content>
                <Frame.Actions>
                  <Icon name={Icons.openExternal} size={16} muted />
                </Frame.Actions>
              </Frame.Row>
            ))
          ) : (
            <Frame.Row>
              <Frame.Content>
                <Frame.Description>No reviews yet</Frame.Description>
              </Frame.Content>
            </Frame.Row>
          )}
        </Frame.Section>
        <Frame.Row
          href={forumUrl(mangaId)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Discussions on AniList, opens the forum"
        >
          <Frame.Content>
            <Frame.Title as="p">Discussions on AniList</Frame.Title>
          </Frame.Content>
          <Frame.Actions>
            <Icon name={Icons.openExternal} size={16} muted />
          </Frame.Actions>
        </Frame.Row>
      </Frame.Panel>
    </Frame>
  );
}
