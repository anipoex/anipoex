import type { ThemeColor } from "@/hooks/use-theme-color";

/**
 * The app's semantic colors in both forms: native needs a value, and Tailwind
 * only emits classes it reads literally (`bg-${token}` would never exist).
 */
export const SEMANTIC_COLOR = {
  primary: {
    token: { fill: "primary", label: "primary-foreground" },
    className: { fill: "bg-primary", label: "text-primary-foreground" },
  },
  secondary: {
    token: { fill: "secondary", label: "secondary-foreground" },
    className: { fill: "bg-secondary", label: "text-secondary-foreground" },
  },
  // `-solid-foreground`: plain `-foreground` is for `-subtle`/`-soft` fills.
  success: {
    token: { fill: "success", label: "success-solid-foreground" },
    className: { fill: "bg-success", label: "text-success-solid-foreground" },
  },
  info: {
    token: { fill: "info", label: "info-solid-foreground" },
    className: { fill: "bg-info", label: "text-info-solid-foreground" },
  },
  warning: {
    token: { fill: "warning", label: "warning-solid-foreground" },
    className: { fill: "bg-warning", label: "text-warning-solid-foreground" },
  },
  destructive: {
    token: { fill: "destructive", label: "destructive-solid-foreground" },
    className: {
      fill: "bg-destructive",
      label: "text-destructive-solid-foreground",
    },
  },
} as const satisfies Record<
  string,
  {
    token: { fill: ThemeColor; label: ThemeColor };
    className: { fill: string; label: string };
  }
>;

export type SemanticColor = keyof typeof SEMANTIC_COLOR;

/** Badge tints (`-subtle`) and the darker text that reads on them, for rows. */
export const BADGE_TINT: Partial<Record<SemanticColor, string>> = {
  success: "bg-success-subtle text-success-foreground",
  info: "bg-info-subtle text-info-foreground",
  warning: "bg-warning-subtle text-warning-foreground",
  destructive: "bg-destructive-subtle text-destructive-foreground",
};
