import {
  Column,
  FilledTonalButton,
  TextButton,
} from "@expo/ui/jetpack-compose";
import { semantics } from "@expo/ui/jetpack-compose/modifiers";
import { Image } from "react-native";
import { SegmentedListItem } from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { Dialog } from "@/components/ui/dialog";
import { RNHostView } from "@/components/ui/host";
import { Label } from "@/features/settings/components/label";
import { useRowProps } from "@/features/settings/hooks/use-row-props";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { useTrackerSection } from "./hooks/use-tracker-section";
import type { TrackerSectionProps } from "./tracker-section";

const LOGO = { width: 24, height: 24 };
const LABEL = { typography: "labelLarge" } as const;

export function TrackerSection({ tracker, onSignIn }: TrackerSectionProps) {
  const account = useTrackerSection(tracker);
  const m3 = useThemeM3Colors();
  const row = useRowProps();

  return (
    <>
      <Label>Also send saves to</Label>
      <SegmentedListItem index={0} count={1} {...row}>
        <SegmentedListItem.Leading>
          <RNHostView matchContents>
            <Image source={tracker.logo} style={LOGO} />
          </RNHostView>
        </SegmentedListItem.Leading>
        <Text>{tracker.name}</Text>
        <SegmentedListItem.Supporting>
          <Text
            style={{ typography: "bodyMedium" }}
            color={account.expired ? m3.error : undefined}
          >
            {account.status}
          </Text>
        </SegmentedListItem.Supporting>
        <SegmentedListItem.Trailing>
          <Column horizontalAlignment="end">
            {account.canSignIn && (
              <FilledTonalButton onClick={onSignIn}>
                <Text
                  style={LABEL}
                  modifiers={[
                    semantics({
                      contentDescription: `Sign in to ${tracker.name}`,
                    }),
                  ]}
                >
                  Sign in
                </Text>
              </FilledTonalButton>
            )}
            {account.canSignOut && (
              <TextButton
                onClick={account.signOut}
                colors={{ contentColor: m3.error }}
              >
                <Text
                  style={LABEL}
                  modifiers={[
                    semantics({
                      contentDescription: `Sign out of ${tracker.name}`,
                    }),
                  ]}
                >
                  Sign out
                </Text>
              </TextButton>
            )}
          </Column>
        </SegmentedListItem.Trailing>
      </SegmentedListItem>
      <Dialog {...account.dialog} />
    </>
  );
}
