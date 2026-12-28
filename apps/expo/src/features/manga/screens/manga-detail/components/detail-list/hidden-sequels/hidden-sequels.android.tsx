import { Column, Row, TextButton } from "@expo/ui/jetpack-compose";
import {
  fillMaxWidth,
  padding,
  semantics,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import type { HiddenSequelsProps } from "./hidden-sequels";
import { useHiddenSequels } from "./hooks/use-hidden-sequels";
import { useShowStatus } from "./hooks/use-show-status";

/** Under Next season: the sequels hidden from the card, with Show. */
export function HiddenSequels({ manga }: HiddenSequelsProps) {
  const { row, status, show } = useShowStatus(useHiddenSequels(manga));
  const m3 = useThemeM3Colors();
  if (!row) return null;

  // Same nodes and button modifiers before and after Show: TalkBack lost its
  // focus when the focused node changed in the commit that pressed it.
  return (
    <Row
      verticalAlignment="center"
      horizontalArrangement={{ spacedBy: 12 }}
      modifiers={[fillMaxWidth(), padding(16, 4, 4, 0)]}
    >
      <Icon name={Icons.exclude} size={18} color={m3.onSurfaceVariant} />
      <Column
        modifiers={[
          weight(1),
          semantics({ contentDescription: status ?? row.spoken }),
          clearAndSetSemantics(),
        ]}
      >
        <Text style={{ typography: "bodyMedium" }} color={m3.onSurfaceVariant}>
          {status ?? `Hidden: ${row.text}`}
        </Text>
        {row.titles && !status && (
          <Text style={{ typography: "bodySmall" }} color={m3.onSurfaceVariant}>
            {row.titles}
          </Text>
        )}
      </Column>
      <TextButton
        onClick={show}
        enabled={!status}
        modifiers={[semantics({ contentDescription: row.label })]}
      >
        <Text
          style={{ typography: "labelLarge" }}
          modifiers={[clearAndSetSemantics()]}
        >
          Show
        </Text>
      </TextButton>
    </Row>
  );
}
