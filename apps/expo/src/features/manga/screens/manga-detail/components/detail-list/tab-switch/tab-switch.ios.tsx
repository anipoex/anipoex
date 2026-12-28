import { Picker } from "@expo/ui/swift-ui";
import {
  listRowBackground,
  listRowSeparator,
  padding,
  pickerStyle,
  tag,
} from "@expo/ui/swift-ui/modifiers";
import { Text } from "@/components/native/swift-ui/text";
import {
  DETAIL_TABS,
  type DetailTab,
  tabLabels,
} from "../../../utils/detail-tab";
import { NO_INSETS } from "../constants";
import type { TabSwitchProps } from "./tab-switch";

/** A segmented control, as a bare row of the detail's `List`. */
export function TabSwitch({ total, tab, onTab }: TabSwitchProps) {
  return (
    <Picker
      selection={tab}
      onSelectionChange={(next) => onTab(next as DetailTab)}
      modifiers={[
        pickerStyle("segmented"),
        NO_INSETS,
        listRowBackground("clear"),
        listRowSeparator("hidden"),
        padding({ bottom: 16 }),
      ]}
    >
      {tabLabels(total).map((label, index) => (
        <Text key={label} modifiers={[tag(DETAIL_TABS[index].key)]}>
          {label}
        </Text>
      ))}
    </Picker>
  );
}
