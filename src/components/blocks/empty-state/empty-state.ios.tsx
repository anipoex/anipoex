// biome-ignore lint/style/noRestrictedImports: the 48pt face; the house Text's font would win
import { Button, Text as TextBase, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityHidden,
  buttonStyle,
  controlSize,
  font,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { Text, useFont } from "@/components/native/swift-ui/text";
import { EnsureHost } from "@/components/ui/host";
import { useFontFamily } from "@/hooks/use-font";
import type { EmptyStateProps } from "./empty-state";
import { useFace } from "./hooks/use-face";

const MUTED = [foregroundStyle("secondary"), multilineTextAlignment("center")];

export function EmptyState({
  title,
  description,
  actions,
  children,
  modifiers,
  compact,
}: EmptyStateProps) {
  const face = useFace();
  const family = useFontFamily("normal");
  const buttonFont = useFont("subheadline", "medium");

  return (
    <EnsureHost className="flex-1">
      <VStack
        spacing={12}
        modifiers={[
          padding({ horizontal: 32, vertical: compact ? 16 : 96 }),
          frame(
            compact
              ? { maxWidth: Infinity }
              : { maxWidth: Infinity, maxHeight: Infinity },
          ),
          ...(modifiers ?? []),
        ]}
      >
        {/* Larger than any text style: the face is art, not text. */}
        <TextBase
          modifiers={[
            font({ textStyle: "largeTitle", size: compact ? 32 : 48, family }),
            ...MUTED,
            // Decoration: VoiceOver read its symbols one by one.
            accessibilityHidden(true),
          ]}
        >
          {face}
        </TextBase>
        <Text
          textStyle="headline"
          weight="medium"
          modifiers={
            compact ? [...MUTED, accessibilityAddTraits(["isHeader"])] : MUTED
          }
        >
          {title}
        </Text>
        {description && (
          <Text textStyle="caption" modifiers={MUTED}>
            {description}
          </Text>
        )}
        {actions?.map(({ label, onPress }, i) => (
          <Button
            // biome-ignore lint/suspicious/noArrayIndexKey: a relabel keeps its focus
            key={i}
            label={label}
            onPress={onPress}
            modifiers={[
              buttonStyle(i === 0 ? "glassProminent" : "glass"),
              controlSize("small"),
              buttonFont,
            ]}
          />
        ))}
        {children}
      </VStack>
    </EnsureHost>
  );
}
