import { Divider, HStack, Spacer, VStack, ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityLabel,
  background,
  clipShape,
  contentShape,
  foregroundStyle,
  frame,
  lineLimit,
  onTapGesture,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useRouter } from "expo-router";
import { memo } from "react";
import { GUTTER } from "@/components/native/constants";
import { Image } from "@/components/native/swift-ui/image";
import { Text } from "@/components/native/swift-ui/text";
import { AVATAR_SIZE, Avatar } from "@/components/ui/avatar";
import type { HomeActivityFragment } from "@/features/home/graphql/home-sections.generated";
import { mangaHref, mangaKey } from "@/features/manga/utils/manga-key";
import { useThemeColor } from "@/hooks/use-theme-color";
import { timeAgo } from "@/utils/time-ago";
import type { ActivitySectionProps } from "./activity-section";
import { activityAction } from "./utils";

/** An inset-grouped card of rows, drawn in the page's scroll. */
export function ActivitySection({ title, activities }: ActivitySectionProps) {
  const cell = useThemeColor("muted");

  return (
    <VStack alignment="leading" spacing={8}>
      <Text
        textStyle="title3"
        weight="bold"
        modifiers={[padding({ horizontal: GUTTER })]}
      >
        {title}
      </Text>
      <VStack
        spacing={0}
        modifiers={[
          background(cell),
          clipShape("roundedRectangle", 22),
          padding({ horizontal: GUTTER }),
        ]}
      >
        {activities.map((activity, i) => (
          <VStack key={activity.id} spacing={0}>
            {i > 0 && (
              <Divider
                modifiers={[padding({ leading: 14 + AVATAR_SIZE.sm + 12 })]}
              />
            )}
            <ActivityRow activity={activity} />
          </VStack>
        ))}
      </VStack>
    </VStack>
  );
}

const ActivityRow = memo(function ActivityRow({
  activity,
}: {
  activity: HomeActivityFragment;
}) {
  const router = useRouter();
  const overlay = useThemeColor("overlay");
  const { user, media } = activity;
  const line = [
    user?.name,
    activityAction(activity),
    media?.title?.userPreferred,
  ]
    .filter(Boolean)
    .join(" ");
  const when = timeAgo(activity.createdAt);

  return (
    <HStack
      spacing={12}
      modifiers={[
        padding({ horizontal: 14, vertical: 10 }),
        frame({ maxWidth: Infinity, alignment: "leading" }),
        contentShape(shapes.rectangle()),
        ...(media
          ? [
              onTapGesture(() =>
                router.push(mangaHref(mangaKey("anilist", media.id))),
              ),
            ]
          : []),
        accessibilityElement("ignore"),
        accessibilityLabel(`${line}, ${when.spoken}`),
        accessibilityAddTraits(["isButton"]),
      ]}
    >
      <Avatar src={user?.avatar?.medium} size="sm" />
      <VStack alignment="leading" spacing={2}>
        <Text textStyle="footnote" modifiers={[lineLimit(2)]}>
          {line}
        </Text>
        <Text textStyle="caption" modifiers={[foregroundStyle("secondary")]}>
          {when.short}
        </Text>
      </VStack>
      <Spacer />
      <ZStack
        modifiers={[
          frame({ width: 30, height: 44 }),
          background(media?.coverImage?.color ?? overlay),
          clipShape("roundedRectangle", 5),
        ]}
      >
        {media?.coverImage?.medium && (
          <Image source={{ uri: media.coverImage.medium }} />
        )}
      </ZStack>
    </HStack>
  );
});
