import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";

/** From md the rail shows, and lists Settings' pages. */
export const useSettingsSplit = () => useBreakpoint().isAtLeast("md");
