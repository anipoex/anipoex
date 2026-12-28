import { useCSSVariable } from "uniwind";

/** Every color token PanelUI's theme defines, without the `--color-` prefix. */
export type ThemeColor =
  | "accent"
  | "accent-foreground"
  | "background"
  | "border"
  | "card"
  | "card-foreground"
  | "chart-1"
  | "chart-2"
  | "chart-3"
  | "chart-4"
  | "chart-5"
  | "destructive"
  | "destructive-foreground"
  | "destructive-soft"
  | "destructive-solid-foreground"
  | "destructive-subtle"
  | "foreground"
  | "info"
  | "info-foreground"
  | "info-soft"
  | "info-solid-foreground"
  | "info-subtle"
  | "input"
  | "inset"
  | "muted"
  | "muted-foreground"
  | "overlay"
  | "overlay-foreground"
  | "popover"
  | "popover-foreground"
  | "primary"
  | "primary-foreground"
  | "ring"
  | "secondary"
  | "secondary-foreground"
  | "skeleton"
  | "success"
  | "success-foreground"
  | "success-soft"
  | "success-solid-foreground"
  | "success-subtle"
  | "surface"
  | "surface-secondary"
  | "surface-tertiary"
  | "warning"
  | "warning-foreground"
  | "warning-soft"
  | "warning-solid-foreground"
  | "warning-subtle";

/**
 * A theme color as a value, for native `@expo/ui` views, React Navigation's
 * theme or an SVG fill. Everywhere else a className is shorter and cheaper.
 *
 * @example
 * ```ts
 * const border = useThemeColor("border");
 * const [primary, muted] = useThemeColor(["primary", "muted-foreground"]);
 * ```
 */
export function useThemeColor(name: ThemeColor): string;
export function useThemeColor<const T extends readonly ThemeColor[]>(
  names: T,
): { [K in keyof T]: string };
export function useThemeColor(name: ThemeColor | readonly ThemeColor[]) {
  const variable = (
    Array.isArray(name)
      ? name.map((token) => `--color-${token}`)
      : `--color-${name}`
  ) as string & string[];

  return useCSSVariable(variable) as string & string[];
}
