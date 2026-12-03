import type { UniversalBaseProps } from "@expo/ui";
import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { Button } from "panelui-web/button";
import { View } from "react-native";
import { useFace } from "./hooks/use-face";

export interface EmptyStateProps {
  title: string;
  description?: string;
  /** Ways out, stacked under the text; the first is the prominent one. */
  actions?: { label: string; onPress: () => void }[];
  children?: React.ReactNode;
  /** iOS and Android only. */
  modifiers?: UniversalBaseProps["modifiers"];
  /** A block among other content: small padding and face, its title a heading. */
  compact?: boolean;
}

export function EmptyState({
  title,
  description,
  actions,
  children,
  compact,
}: EmptyStateProps) {
  const face = useFace();

  return (
    <View
      className={cn(
        "items-center justify-center gap-3 px-8",
        compact ? "py-6" : "flex-1 py-24",
      )}
    >
      <Typography
        align="center"
        muted
        className={compact ? "text-3xl" : "text-5xl"}
        aria-hidden
      >
        {face}
      </Typography>
      <Typography
        type="h5"
        weight="medium"
        align="center"
        muted
        // The level of a section's `Frame.Title`
        {...(compact && { role: "heading", "aria-level": 3 })}
      >
        {title}
      </Typography>
      {description && (
        <Typography type="body-xs" align="center" muted>
          {description}
        </Typography>
      )}
      {actions && actions.length > 0 && (
        <View className="mt-1 items-center gap-1.5">
          {actions.map(({ label, onPress }, i) => (
            <Button
              // biome-ignore lint/suspicious/noArrayIndexKey: a relabel keeps its focus
              key={i}
              variant={i === 0 ? "secondary" : "ghost"}
              size="sm"
              onClick={onPress}
            >
              {label}
            </Button>
          ))}
        </View>
      )}
      {children}
    </View>
  );
}
