import { Box, Column, TextButton } from "@expo/ui/jetpack-compose";
import {
  fillMaxWidth,
  onVisibilityChanged,
  padding,
} from "@expo/ui/jetpack-compose/modifiers";
import { Text } from "@/components/native/jetpack-compose/text";
import { Loader } from "@/components/ui/loader";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import type { ListFooterProps } from "./list-footer";

/**
 * The list's last item: in view, it asks for the next page
 * (`onVisibilityChanged`, since `LazyColumn` has no end-reached event), or a
 * button does when `paused`.
 */
export function ListFooter({
  moreFailed,
  ended,
  failedText,
  endText,
  paused,
  onLoadMore,
}: ListFooterProps) {
  const m3 = useThemeM3Colors();
  const muted = {
    style: { typography: "bodyMedium" as const },
    color: m3.onSurfaceVariant,
  };

  if (moreFailed)
    return (
      <Column
        horizontalAlignment="center"
        modifiers={[fillMaxWidth(), padding(16, 16, 16, 24)]}
      >
        <Text {...muted}>{failedText}</Text>
        <TextButton onClick={onLoadMore}>
          <Text style={{ typography: "labelLarge" }}>Retry</Text>
        </TextButton>
      </Column>
    );
  if (ended)
    return endText ? (
      <Column
        horizontalAlignment="center"
        modifiers={[fillMaxWidth(), padding(16, 16, 16, 24)]}
      >
        <Text {...muted}>{endText}</Text>
      </Column>
    ) : null;
  if (paused)
    return (
      <Column
        horizontalAlignment="center"
        modifiers={[fillMaxWidth(), padding(16, 8, 16, 16)]}
      >
        <TextButton onClick={onLoadMore}>
          <Text style={{ typography: "labelLarge" }}>Load more</Text>
        </TextButton>
      </Column>
    );
  return (
    <Box
      contentAlignment="center"
      modifiers={[
        fillMaxWidth(),
        padding(16, 16, 16, 24),
        onVisibilityChanged((visible) => visible && onLoadMore(), {
          minFractionVisible: 0.1,
        }),
      ]}
    >
      <Loader />
    </Box>
  );
}
