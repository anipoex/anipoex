import { Button } from "panelui-web/button";
import { View } from "react-native";
import type { IconName } from "@/components/ui/icon";

export interface EndActionProps {
  label: string;
  onPress: () => void;
  /**
   * Before the label, in M3's tonal button.
   * @platform android
   */
  icon?: IconName;
}

/** A page's last, quiet action, centered under its content. */
export function EndAction({ label, onPress }: EndActionProps) {
  return (
    <View className="items-center">
      <Button variant="ghost" onClick={onPress}>
        {label}
      </Button>
    </View>
  );
}
