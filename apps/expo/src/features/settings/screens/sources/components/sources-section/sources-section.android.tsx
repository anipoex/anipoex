import HourglassIcon from "@expo/material-symbols/hourglass.xml";
import ManageSearchIcon from "@expo/material-symbols/manage_search.xml";
import NotificationSettingsIcon from "@expo/material-symbols/notification_settings.xml";
import NotificationsIcon from "@expo/material-symbols/notifications.xml";
import TranslateIcon from "@expo/material-symbols/translate.xml";
import { Column, Row } from "@expo/ui/jetpack-compose";
import { Computed, Memo } from "@legendapp/state/react";
import { useRouter } from "expo-router";
import {
  SEGMENTED_GAP,
  SegmentedListItem,
} from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import { LeadingIcon } from "@/features/settings/components/leading-icon";
import { DESCRIPTIONS, SLOW_SKIP_OPTIONS } from "@/features/settings/constants";
import { useRowProps } from "@/features/settings/hooks/use-row-props";
import { languagesLabel } from "@/features/settings/utils/languages-label";
import { settings$ } from "@/state/settings";
import { openNotificationSettings } from "@/utils/local-notifications";
import { useNewChapterNotifications } from "./hooks/use-new-chapter-notifications";

const toggleAutoPick = () => settings$.sources.autoPick.set((on) => !on);

export function SourcesSection() {
  const router = useRouter();
  const row = useRowProps();
  const notify = useNewChapterNotifications();
  const count = notify.blocked ? 5 : 4;

  return (
    <Column verticalArrangement={{ spacedBy: SEGMENTED_GAP }}>
      <Computed>
        {() => (
          <SegmentedListItem
            index={0}
            count={count}
            {...row}
            checked={settings$.sources.autoPick.get()}
            onPress={toggleAutoPick}
          >
            <SegmentedListItem.Leading>
              <LeadingIcon name={ManageSearchIcon} />
            </SegmentedListItem.Leading>
            <Text>Auto-pick a source</Text>
            <SegmentedListItem.Supporting>
              <Text style={{ typography: "bodyMedium" }}>
                {DESCRIPTIONS.autoPick}
              </Text>
            </SegmentedListItem.Supporting>
          </SegmentedListItem>
        )}
      </Computed>
      <Computed>
        {() => {
          const slowSkip = settings$.sources.slowSkip.get();

          return (
            <Menu
              items={SLOW_SKIP_OPTIONS.map((option) => ({
                label: option.label,
                checked: option.seconds === slowSkip,
                onPress: () => settings$.sources.slowSkip.set(option.seconds),
              }))}
            >
              <SegmentedListItem index={1} count={count} {...row}>
                <SegmentedListItem.Leading>
                  <LeadingIcon name={HourglassIcon} />
                </SegmentedListItem.Leading>
                <Text>Skip slow sources</Text>
                <SegmentedListItem.Supporting>
                  <Text style={{ typography: "bodyMedium" }}>
                    {DESCRIPTIONS.slowSkip}
                  </Text>
                </SegmentedListItem.Supporting>
                <SegmentedListItem.Trailing>
                  <Row verticalAlignment="center">
                    <Text>
                      {SLOW_SKIP_OPTIONS.find(
                        (option) => option.seconds === slowSkip,
                      )?.label ?? `${slowSkip} s`}
                    </Text>
                    <Icon name={Icons.chevronDown} color="inherit" />
                  </Row>
                </SegmentedListItem.Trailing>
              </SegmentedListItem>
            </Menu>
          );
        }}
      </Computed>
      <SegmentedListItem
        index={2}
        count={count}
        {...row}
        onPress={() => router.push("/settings/languages")}
      >
        <SegmentedListItem.Leading>
          <LeadingIcon name={TranslateIcon} />
        </SegmentedListItem.Leading>
        <Text>Languages</Text>
        <SegmentedListItem.Trailing>
          <Row verticalAlignment="center">
            <Memo>{() => <Text>{languagesLabel()}</Text>}</Memo>
            <Icon name={Icons.chevronRight} muted />
          </Row>
        </SegmentedListItem.Trailing>
      </SegmentedListItem>
      <SegmentedListItem
        index={3}
        count={count}
        {...row}
        checked={notify.on}
        onPress={() => notify.setOn(!notify.on)}
      >
        <SegmentedListItem.Leading>
          <LeadingIcon name={NotificationsIcon} />
        </SegmentedListItem.Leading>
        <Text>New chapter notifications</Text>
        <SegmentedListItem.Supporting>
          <Text style={{ typography: "bodyMedium" }}>
            {notify.blocked
              ? DESCRIPTIONS.newChaptersBlocked
              : DESCRIPTIONS.newChapters}
          </Text>
        </SegmentedListItem.Supporting>
      </SegmentedListItem>
      {notify.blocked && (
        <SegmentedListItem
          index={4}
          count={count}
          {...row}
          onPress={openNotificationSettings}
        >
          <SegmentedListItem.Leading>
            <LeadingIcon name={NotificationSettingsIcon} />
          </SegmentedListItem.Leading>
          <Text>Open settings</Text>
          <SegmentedListItem.Trailing>
            <Icon name={Icons.openExternal} muted />
          </SegmentedListItem.Trailing>
        </SegmentedListItem>
      )}
    </Column>
  );
}
