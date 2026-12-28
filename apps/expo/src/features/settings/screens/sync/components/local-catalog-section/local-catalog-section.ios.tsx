import { Button, HStack, Section, Spacer, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityHidden,
  foregroundStyle,
  frame,
} from "@expo/ui/swift-ui/modifiers";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
import { Text } from "@/components/native/swift-ui/text";
import { Icon, Icons } from "@/components/ui/icon";
import { Loader } from "@/components/ui/loader";
import { ContextMenu, Menu } from "@/components/ui/menu";
import { useRowBackground } from "@/features/settings/hooks/use-row-background";
import { useThemeColor } from "@/hooks/use-theme-color";
import { CATALOG_FOOTER } from "./constants";
import { useLocalCatalogSection } from "./hooks/use-local-catalog-section";

/** iOS: the bound gist's actions sit in its row's context menu. */
export function LocalCatalogSection() {
  const section = useLocalCatalogSection();
  const rowBackground = useRowBackground();
  const primary = useThemeColor("primary");
  const destructive = useThemeColor("destructive");
  if (!section.visible) return null;

  const lines = (
    <>
      <Icon
        name={Icons.device}
        size={20}
        muted
        modifiers={[frame({ width: 28 }), accessibilityHidden()]}
      />
      <VStack alignment="leading" spacing={2}>
        {/* Inside a Button the title would take the tint. */}
        <Text modifiers={[foregroundStyle("primary")]}>{section.title}</Text>
        <Text
          textStyle="subheadline"
          modifiers={[
            foregroundStyle(section.failed ? destructive : "secondary"),
          ]}
        >
          {section.status}
        </Text>
      </VStack>
      <Spacer />
    </>
  );

  return (
    <Section
      modifiers={[rowBackground]}
      header={<Text>Local catalog</Text>}
      footer={<Text>{CATALOG_FOOTER}</Text>}
    >
      {section.menu ? (
        <ContextMenu items={section.menu}>
          <HStack spacing={12} modifiers={ROW_FILL}>
            {lines}
            {section.busy ? (
              <Loader size="sm" />
            ) : (
              <Icon name={Icons.check} size={15} muted />
            )}
          </HStack>
        </ContextMenu>
      ) : section.picks ? (
        <Menu items={section.picks}>
          <HStack spacing={12} modifiers={ROW_FILL}>
            {lines}
            <Text modifiers={[foregroundStyle(primary)]}>Pick</Text>
          </HStack>
        </Menu>
      ) : section.action ? (
        <Button onPress={section.action.onPress}>
          <HStack spacing={12} modifiers={ROW_FILL}>
            {lines}
            <Text modifiers={[foregroundStyle(primary)]}>
              {section.action.label}
            </Text>
          </HStack>
        </Button>
      ) : (
        <HStack spacing={12} modifiers={ROW_FILL}>
          {lines}
          {section.busy ? <Loader size="sm" /> : null}
        </HStack>
      )}
    </Section>
  );
}
