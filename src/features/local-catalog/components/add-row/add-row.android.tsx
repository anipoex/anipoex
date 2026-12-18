import { Column, TextButton } from "@expo/ui/jetpack-compose";
import { fillMaxWidth, padding } from "@expo/ui/jetpack-compose/modifiers";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GUTTER } from "@/components/native/constants";
import { Text } from "@/components/native/jetpack-compose/text";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { openAdd } from "../../utils/open-add";
import type { AddRowProps } from "./add-row";

/** After a search's results: adds the manga by hand. */
export function AddRow({ title }: AddRowProps) {
  const m3 = useThemeM3Colors();
  const insets = useSafeAreaInsets();
  return (
    <Column
      horizontalAlignment="center"
      modifiers={[
        fillMaxWidth(),
        padding(GUTTER + insets.left, 16, GUTTER + insets.right, 16),
      ]}
    >
      <Text
        style={{ typography: "bodySmall", textAlign: "center" }}
        color={m3.onSurfaceVariant}
      >
        Not what you're looking for?
      </Text>
      <TextButton onClick={() => openAdd({ title })}>
        <Text style={{ typography: "labelLarge" }}>Add manually</Text>
      </TextButton>
    </Column>
  );
}
