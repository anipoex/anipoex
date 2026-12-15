import {
  Column,
  IconButton,
  IconToggleButton,
  Row,
} from "@expo/ui/jetpack-compose";
import { padding, semantics, weight } from "@expo/ui/jetpack-compose/modifiers";
import { heading } from "@/components/native/jetpack-compose/heading";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import type { SheetHeaderAction, SheetHeaderProps } from "./sheet-header";

/** M3's icon buttons after the title; a `selected` action is a toggle. */
export function SheetHeader({
  title,
  subtitle,
  actions = [],
}: SheetHeaderProps) {
  const m3 = useThemeM3Colors();

  return (
    <Row
      verticalAlignment="top"
      horizontalArrangement={{ spacedBy: 8 }}
      modifiers={[padding(16, 16, 16, 16)]}
    >
      <Column verticalArrangement={{ spacedBy: 2 }} modifiers={[weight(1)]}>
        <Text
          style={{ typography: "titleLarge" }}
          maxLines={2}
          overflow="ellipsis"
          modifiers={[heading()]}
        >
          {title}
        </Text>
        {subtitle != null && (
          <Text
            style={{ typography: "bodyMedium" }}
            color={m3.onSurfaceVariant}
          >
            {subtitle}
          </Text>
        )}
      </Column>
      {actions.map((action) =>
        action.menu ? (
          <Menu key={action.label} items={action.menu}>
            <ActionButton {...action} />
          </Menu>
        ) : (
          <ActionButton key={action.label} {...action} />
        ),
      )}
    </Row>
  );
}

function ActionButton({ icon, label, onPress, selected }: SheetHeaderAction) {
  const description = [semantics({ contentDescription: label })];

  return selected === undefined ? (
    <IconButton onClick={onPress} modifiers={description}>
      <Icon name={icon} color="inherit" />
    </IconButton>
  ) : (
    <IconToggleButton
      checked={selected}
      onCheckedChange={() => onPress?.()}
      modifiers={description}
    >
      <Icon name={icon} color="inherit" />
    </IconToggleButton>
  );
}
