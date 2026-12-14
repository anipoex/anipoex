import { useValue } from "@legendapp/state/react";
import { SegmentedListItem } from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { Avatar } from "@/components/ui/avatar";
import { useRowProps } from "@/features/settings/hooks/use-row-props";
import { greeting } from "@/features/settings/utils/greeting";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { session$ } from "@/state/session";
import type { AccountSectionProps } from "./account-section";

export function AccountSection({ onPress }: AccountSectionProps) {
  const user = useValue(session$.user);
  const m3 = useThemeM3Colors();
  const row = useRowProps();

  return (
    <SegmentedListItem index={0} count={1} {...row} onPress={onPress}>
      <SegmentedListItem.Leading>
        <Avatar
          src={user?.avatarUrl}
          name={user?.name ?? ""}
          background={m3.primaryContainer}
          color={m3.onPrimaryContainer}
        />
      </SegmentedListItem.Leading>
      <Text>{greeting(user?.name)}</Text>
      <SegmentedListItem.Supporting>
        <Text style={{ typography: "bodyMedium" }}>Signed in with AniList</Text>
      </SegmentedListItem.Supporting>
    </SegmentedListItem>
  );
}
