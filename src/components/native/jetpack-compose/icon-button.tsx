import {
  IconButton as IconButtonBase,
  type IconButtonProps,
  IconToggleButton as IconToggleButtonBase,
  type ToggleButtonProps,
} from "@expo/ui/jetpack-compose";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";

/** M3's 38% for disabled content, as the last byte of `#rrggbbaa`. */
const DISABLED_ALPHA = "61";

/**
 * M3 saves the first icon button's color for its whole `Host`: after a theme
 * switch that is the old theme's, from a list row still animating.
 */
function useRestingColors() {
  const color = useThemeM3Colors().onSurfaceVariant;
  return {
    contentColor: color,
    disabledContentColor: `${color.slice(0, 7)}${DISABLED_ALPHA}`,
  };
}

export function IconButton({ colors, ...props }: IconButtonProps) {
  const resting = useRestingColors();
  return <IconButtonBase {...props} colors={{ ...resting, ...colors }} />;
}

export function IconToggleButton({ colors, ...props }: ToggleButtonProps) {
  const resting = useRestingColors();
  return <IconToggleButtonBase {...props} colors={{ ...resting, ...colors }} />;
}
