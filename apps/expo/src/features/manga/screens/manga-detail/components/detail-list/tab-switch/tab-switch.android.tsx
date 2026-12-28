import { Box } from "@expo/ui/jetpack-compose";
import { fillMaxWidth, padding } from "@expo/ui/jetpack-compose/modifiers";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GUTTER } from "@/components/native/constants";
import { ButtonGroup } from "@/components/native/jetpack-compose/button-group";
import { DETAIL_TABS, tabLabels } from "../../../utils/detail-tab";
import type { TabSwitchProps } from "./tab-switch";

/**
 * A connected group, as iOS's segmented control: M3 lists switching views
 * among its uses, and it needs no new module.
 */
export function TabSwitch({ total, tab, onTab }: TabSwitchProps) {
  const insets = useSafeAreaInsets();

  return (
    <Box
      modifiers={[
        fillMaxWidth(),
        padding(GUTTER + insets.left, 0, GUTTER + insets.right, 16),
      ]}
    >
      <ButtonGroup
        options={tabLabels(total)}
        selected={[DETAIL_TABS.findIndex(({ key }) => key === tab)]}
        onChange={(index) => onTab(DETAIL_TABS[index].key)}
        modifiers={[fillMaxWidth()]}
      />
    </Box>
  );
}
