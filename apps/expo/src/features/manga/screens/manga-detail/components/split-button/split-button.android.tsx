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
import type { SplitButtonProps } from "./split-button";

type Colors = { containerColor: string; contentColor: string };

/** M3 Expressive split button, tonal. */
export function SplitButton({
  label,
  onPress,
  menu,
  menuLabel,
  dot = false,
}: SplitButtonProps) {
  const m3 = useThemeM3Colors();
  const colors = {
    containerColor: m3.secondaryContainer,
    contentColor: m3.onSecondaryContainer,
  };

  return (
    <SplitButtonLayout>
      <SplitButtonLayout.LeadingButton>
        <SplitButtonLeadingButton onClick={onPress} colors={colors}>
          <Text
            style={{ typography: "labelLarge" }}
            maxLines={1}
            overflow="ellipsis"
          >
            {label}
          </Text>
        </SplitButtonLeadingButton>
      </SplitButtonLayout.LeadingButton>
      <SplitButtonLayout.TrailingButton>
        <Menu items={menu}>
          <Trailing colors={colors} dot={dot} label={menuLabel} />
        </Menu>
      </SplitButtonLayout.TrailingButton>
    </SplitButtonLayout>
  );
}

/** The menu's trigger: the house `Menu` hands it `onPress` and `expanded`. */
function Trailing({
  colors,
  dot,
  label,
  onPress,
  expanded = false,
}: {
  colors: Colors;
  dot: boolean;
  label: string;
  onPress?: () => void;
  expanded?: boolean;
}) {
  const success = useColors("success").container;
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
        {dot && success && (
          <Box
            modifiers={[
              align("topEnd"),
              size(6, 6),
              clip(Shapes.Circle),
              background(success),
            ]}
          />
        )}
      </Box>
    </SplitButtonTrailingButton>
  );
}
