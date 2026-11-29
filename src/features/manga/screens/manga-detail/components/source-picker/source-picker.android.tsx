import {
  Box,
  SplitButtonLayout,
  SplitButtonLeadingButton,
  SplitButtonTrailingButton,
} from "@expo/ui/jetpack-compose";
import {
  align,
  background,
  clip,
  rotate,
  Shapes,
  semantics,
  size,
} from "@expo/ui/jetpack-compose/modifiers";
import { Text } from "@/components/native/jetpack-compose/text";
import { useColors } from "@/components/ui/badge/badge.android";
import { Icon, Icons } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { useSourcePicker } from "../../hooks/use-source-picker";
import type { SourcePickerProps } from "./source-picker";

/** M3 Expressive split button, tonal as the picker was. */
export function SourcePicker({ manga }: SourcePickerProps) {
  const picker = useSourcePicker(manga);
  const m3 = useThemeM3Colors();
  const colors = {
    containerColor: m3.secondaryContainer,
    contentColor: m3.onSecondaryContainer,
  };

  return (
    <SplitButtonLayout>
      <SplitButtonLayout.LeadingButton>
        <SplitButtonLeadingButton onClick={picker.open} colors={colors}>
          <Text
            style={{ typography: "labelLarge" }}
            maxLines={1}
            overflow="ellipsis"
          >
            {picker.label}
          </Text>
        </SplitButtonLeadingButton>
      </SplitButtonLayout.LeadingButton>
      <SplitButtonLayout.TrailingButton>
        <Menu items={picker.menu}>
          <Trailing
            colors={colors}
            ahead={picker.ahead > 0}
            label={picker.menuLabel}
          />
        </Menu>
      </SplitButtonLayout.TrailingButton>
    </SplitButtonLayout>
  );
}

/** The menu's trigger: the house `Menu` hands it `onPress` and `expanded`. */
function Trailing({
  colors,
  ahead,
  label,
  onPress,
  expanded = false,
}: {
  colors: { containerColor: string; contentColor: string };
  ahead: boolean;
  label: string;
  onPress?: () => void;
  expanded?: boolean;
}) {
  const dot = useColors("success").container;
  return (
    <SplitButtonTrailingButton
      checked={expanded}
      onCheckedChange={() => onPress?.()}
      colors={colors}
      modifiers={[semantics({ contentDescription: label })]}
    >
      <Box>
        <Icon
          name={Icons.chevronDown}
          size={18}
          color="inherit"
          modifiers={[rotate(expanded ? 180 : 0)]}
        />
        {ahead && dot && (
          <Box
            modifiers={[
              align("topEnd"),
              size(6, 6),
              clip(Shapes.Circle),
              background(dot),
            ]}
          />
        )}
      </Box>
    </SplitButtonTrailingButton>
  );
}
