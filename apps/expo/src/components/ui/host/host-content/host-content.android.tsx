import { Surface } from "@expo/ui/jetpack-compose";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";

/**
 * Only `Surface` provides `LocalContentColor`, which defaults to black: without
 * it, icons, M3 button content and ripples stay black in dark mode.
 */
export function HostContent({ children }: { children: React.ReactNode }) {
  const m3 = useThemeM3Colors();

  return (
    <Surface color="transparent" contentColor={m3.onSurface}>
      {children}
    </Surface>
  );
}
