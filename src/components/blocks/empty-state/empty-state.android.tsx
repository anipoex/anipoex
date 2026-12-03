import {
  Column,
  FilledTonalButton,
  TextButton,
} from "@expo/ui/jetpack-compose";
import {
  fillMaxSize,
  fillMaxWidth,
  padding,
} from "@expo/ui/jetpack-compose/modifiers";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { heading } from "@/components/native/jetpack-compose/heading";
import { Text } from "@/components/native/jetpack-compose/text";
import { EnsureHost } from "@/components/ui/host";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import type { EmptyStateProps } from "./empty-state";
import { useFace } from "./hooks/use-face";

/**
 * Centred in what it's given; `modifiers` sit between the fill and the
 * padding, so a `verticalScroll()` keeps the viewport as the minimum height.
 */
export function EmptyState({
  title,
  description,
  actions,
  children,
  modifiers,
  compact,
}: EmptyStateProps) {
  const face = useFace();
  const m3 = useThemeM3Colors();
  const muted = m3.onSurfaceVariant;

  return (
    <EnsureHost className="flex-1">
      <Column
        verticalArrangement="center"
        horizontalAlignment="center"
        modifiers={[
          // In a list, a filled height is the whole list
          compact ? fillMaxWidth() : fillMaxSize(),
          ...(modifiers ?? []),
          compact ? padding(32, 16, 32, 16) : padding(32, 96, 32, 96),
        ]}
      >
        <Column
          verticalArrangement={{ spacedBy: 12 }}
          horizontalAlignment="center"
        >
          <Text
            style={{
              fontSize: compact ? 32 : 48,
              lineHeight: compact ? 32 : 48,
            }}
            color={muted}
            // Decoration: TalkBack read its symbols one by one.
            modifiers={[clearAndSetSemantics()]}
          >
            {face}
          </Text>
          <Text
            style={{ typography: "titleMedium", textAlign: "center" }}
            color={muted}
            modifiers={compact ? [heading()] : undefined}
          >
            {title}
          </Text>
          {description && (
            <Text
              style={{ typography: "bodySmall", textAlign: "center" }}
              color={muted}
            >
              {description}
            </Text>
          )}
          {actions?.map(({ label, onPress }, i) => {
            const Action = i === 0 ? FilledTonalButton : TextButton;
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: a relabel keeps its focus
              <Action key={i} onClick={onPress}>
                <Text style={{ typography: "labelLarge" }}>{label}</Text>
              </Action>
            );
          })}
          {children}
        </Column>
      </Column>
    </EnsureHost>
  );
}
