import { useUniwind } from "uniwind";
import { THEME_FAMILIES, type ThemeMode } from "@/state/theme/constants";

/**
 * The mode of the theme being painted. It follows Uniwind's transition: a store
 * read would re-theme the whole app in the commit that shows the pick.
 */
export function useThemeMode(): ThemeMode {
  const { theme } = useUniwind();
  return THEME_FAMILIES.some((family) => family.dark === theme)
    ? "dark"
    : "light";
}
