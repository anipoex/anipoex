import { Column } from "@expo/ui/jetpack-compose";
import { padding } from "@expo/ui/jetpack-compose/modifiers";
import { Image } from "react-native";
import { SegmentedListItem } from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { RNHostView } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { Loader } from "@/components/ui/loader";
import { Menu } from "@/components/ui/menu";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useTrackerRow } from "./hooks/use-tracker-row";
import type { TrackerRowProps } from "./tracker-row";

const LOGO = { width: 24, height: 24 };

export function TrackerRow(props: TrackerRowProps) {
  const { name, logo } = props.tracker;
  const row = useTrackerRow(props);
  const m3 = useThemeM3Colors();
  const warning = useThemeColor("warning-foreground");
  if (!row) return null;

  const item = (
    <SegmentedListItem
      index={0}
      count={1}
      colors={{ containerColor: m3.surfaceContainerHighest }}
      verticalAlignment="center"
      onPress={row.onPress}
      accessibilityLabel={`${name}, ${row.spoken}`}
    >
      <SegmentedListItem.Leading>
        <RNHostView matchContents>
          <Image source={logo} style={LOGO} />
        </RNHostView>
      </SegmentedListItem.Leading>
      <Text>{name}</Text>
      <SegmentedListItem.Supporting>
        <Text
          style={{ typography: "bodyMedium" }}
          color={row.tone && { warning, destructive: m3.error }[row.tone]}
        >
          {row.text}
        </Text>
      </SegmentedListItem.Supporting>
      <SegmentedListItem.Trailing>
        {row.busy ? (
          <Loader size="sm" />
        ) : (
          <Icon
            name={row.onPress ? Icons.chevronRight : Icons.chevronDown}
            color="inherit"
          />
        )}
      </SegmentedListItem.Trailing>
    </SegmentedListItem>
  );

  return (
    <Column modifiers={[padding(16, 0, 16, 16)]}>
      {row.onPress ? item : <Menu items={row.menu}>{item}</Menu>}
      {row.dialog}
    </Column>
  );
}
