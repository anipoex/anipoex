import { Box, FilledTonalButton, Row } from "@expo/ui/jetpack-compose";
import { fillMaxWidth, padding } from "@expo/ui/jetpack-compose/modifiers";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon } from "@/components/ui/icon";
import type { EndActionProps } from "./end-action";

export function EndAction({ label, onPress, icon }: EndActionProps) {
  return (
    <Box
      contentAlignment="center"
      modifiers={[fillMaxWidth(), padding(0, 28, 0, 8)]}
    >
      <FilledTonalButton onClick={onPress}>
        <Row verticalAlignment="center" horizontalArrangement={{ spacedBy: 8 }}>
          {icon && <Icon name={icon} size={18} color="inherit" />}
          <Text style={{ typography: "labelLarge" }}>{label}</Text>
        </Row>
      </FilledTonalButton>
    </Box>
  );
}
