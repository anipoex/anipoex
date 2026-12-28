import { Box, FilledTonalButton, Row } from "@expo/ui/jetpack-compose";
import { fillMaxWidth, padding } from "@expo/ui/jetpack-compose/modifiers";
import type { ReactNode } from "react";
import { SegmentedListItem } from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { Loader } from "@/components/ui/loader";
import { ContextMenu, Menu } from "@/components/ui/menu";
import { Label } from "@/features/settings/components/label";
import { LeadingIcon } from "@/features/settings/components/leading-icon";
import { useRowProps } from "@/features/settings/hooks/use-row-props";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { CATALOG_FOOTER } from "./constants";
import { useLocalCatalogSection } from "./hooks/use-local-catalog-section";

/** Android: one segmented row; a long press holds the bound gist's actions. */
export function LocalCatalogSection() {
  const section = useLocalCatalogSection();
  const row = useRowProps();
  const m3 = useThemeM3Colors();
  if (!section.visible) return null;

  const item = (trailing: ReactNode, onPress?: () => void) => (
    <SegmentedListItem index={0} count={1} {...row} onPress={onPress}>
      <SegmentedListItem.Leading>
        <LeadingIcon name={Icons.device} />
      </SegmentedListItem.Leading>
      <Text>{section.title}</Text>
      <SegmentedListItem.Supporting>
        <Text
          style={{ typography: "bodyMedium" }}
          color={section.failed ? m3.error : undefined}
        >
          {section.status}
        </Text>
      </SegmentedListItem.Supporting>
      {/* Always mounted: a slot added after mount never shows. */}
      <SegmentedListItem.Trailing>
        <Box contentAlignment="center">{trailing}</Box>
      </SegmentedListItem.Trailing>
    </SegmentedListItem>
  );

  return (
    <>
      <Label>Local catalog</Label>
      {section.menu ? (
        <ContextMenu items={section.menu}>
          {item(section.busy ? <Loader size="sm" /> : null)}
        </ContextMenu>
      ) : section.picks ? (
        <Menu items={section.picks}>
          {item(<Icon name={Icons.chevronDown} color="inherit" />)}
        </Menu>
      ) : section.action ? (
        item(
          <FilledTonalButton onClick={section.action.onPress}>
            <Text style={{ typography: "labelLarge" }}>
              {section.action.label}
            </Text>
          </FilledTonalButton>,
          section.action.onPress,
        )
      ) : (
        item(section.busy ? <Loader size="sm" /> : null)
      )}
      <Row modifiers={[fillMaxWidth(), padding(16, 0, 0, 0)]}>
        <Text style={{ typography: "bodySmall" }} color={m3.onSurfaceVariant}>
          {CATALOG_FOOTER}
        </Text>
      </Row>
    </>
  );
}
