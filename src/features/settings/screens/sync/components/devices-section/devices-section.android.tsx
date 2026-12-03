import { Box, Column } from "@expo/ui/jetpack-compose";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import {
  SEGMENTED_GAP,
  SegmentedListItem,
} from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { Badge } from "@/components/ui/badge";
import { ContextMenu } from "@/components/ui/menu";
import { Label } from "@/features/settings/components/label";
import { LeadingIcon } from "@/features/settings/components/leading-icon";
import { useRowProps } from "@/features/settings/hooks/use-row-props";
import { useSyncDevices } from "../../hooks/use-sync-devices";

export function DevicesSection() {
  const devices = useSyncDevices();
  const row = useRowProps();
  if (!devices.length) return null;

  return (
    <>
      <Label>Devices</Label>
      <Column verticalArrangement={{ spacedBy: SEGMENTED_GAP }}>
        {devices.map((device, i) => {
          const item = (
            <SegmentedListItem
              key={device.id}
              index={i}
              count={devices.length}
              {...row}
              // One TalkBack stop: a row without a menu isn't clickable, so
              // nothing merged its three texts.
              accessibilityLabel={[
                device.title,
                device.detail,
                device.current && "this device",
              ]
                .filter(Boolean)
                .join(", ")}
            >
              <SegmentedListItem.Leading>
                <LeadingIcon name={device.icon} />
              </SegmentedListItem.Leading>
              <Text>{device.title}</Text>
              {device.detail ? (
                <SegmentedListItem.Supporting>
                  <Text style={{ typography: "bodyMedium" }}>
                    {device.detail}
                  </Text>
                </SegmentedListItem.Supporting>
              ) : null}
              {/* Rows key by id, so the current one never gains this slot later. */}
              {device.current ? (
                <SegmentedListItem.Trailing>
                  <Box modifiers={[clearAndSetSemantics()]}>
                    <Badge color="primary">This device</Badge>
                  </Box>
                </SegmentedListItem.Trailing>
              ) : null}
            </SegmentedListItem>
          );
          return device.menu ? (
            <ContextMenu key={device.id} items={device.menu}>
              {item}
            </ContextMenu>
          ) : (
            item
          );
        })}
      </Column>
    </>
  );
}
