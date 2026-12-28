import { Column, Row } from "@expo/ui/jetpack-compose";
import { padding, semantics, weight } from "@expo/ui/jetpack-compose/modifiers";
import { CountedTitle } from "@/components/native/jetpack-compose/counted-title";
import { heading } from "@/components/native/jetpack-compose/heading";
import {
  IconButton,
  IconToggleButton,
} from "@/components/native/jetpack-compose/icon-button";
import { stateDescription } from "@/components/native/jetpack-compose/state-description";
import { Text } from "@/components/native/jetpack-compose/text";
import { Icon } from "@/components/ui/icon";
import { Loader } from "@/components/ui/loader";
import { Menu } from "@/components/ui/menu";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import type { SheetHeaderAction, SheetHeaderProps } from "./sheet-header";

/** M3's icon buttons after the title; a `selected` action is a toggle. */
export function SheetHeader({
  title,
  count,
  subtitle,
  actions = [],
  accessory,
  children,
}: SheetHeaderProps) {
  const m3 = useThemeM3Colors();

  return (
    <Column
      verticalArrangement={{ spacedBy: 2 }}
      modifiers={[padding(16, 16, 16, 16)]}
    >
      <Row
        verticalAlignment={subtitle == null ? "center" : "top"}
        horizontalArrangement={{ spacedBy: 8 }}
      >
        <Column verticalArrangement={{ spacedBy: 2 }} modifiers={[weight(1)]}>
          {count == null ? (
            <Text
              style={{ typography: "titleLarge" }}
              maxLines={2}
              overflow="ellipsis"
              modifiers={[heading()]}
            >
              {title}
            </Text>
          ) : (
            <Row
              verticalAlignment="center"
              horizontalArrangement={{ spacedBy: 8 }}
            >
              <CountedTitle
                title={title}
                count={count}
                typography="titleLarge"
              />
            </Row>
          )}
          {typeof subtitle === "string" ? (
            <Text
              style={{ typography: "bodyMedium" }}
              color={m3.onSurfaceVariant}
            >
              {subtitle}
            </Text>
          ) : (
            subtitle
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
        {accessory}
      </Row>
      {children}
    </Column>
  );
}

function ActionButton({
  icon,
  label,
  onPress,
  menu,
  selected,
  disabled,
  loading,
}: SheetHeaderAction) {
  const m3 = useThemeM3Colors();
  const description = [
    semantics({ contentDescription: label }),
    // A menu isn't a toggle: its button says the state instead.
    ...(menu && selected !== undefined
      ? [stateDescription(selected ? "On" : "Off")]
      : []),
  ];
  const glyph = loading ? (
    <Loader size="sm" />
  ) : (
    <Icon name={icon} color="inherit" />
  );

  return menu || selected === undefined ? (
    <IconButton
      enabled={!disabled && !loading}
      onClick={onPress}
      colors={{ contentColor: selected ? m3.primary : m3.onSurface }}
      modifiers={description}
    >
      {glyph}
    </IconButton>
  ) : (
    <IconToggleButton
      checked={selected}
      enabled={!disabled && !loading}
      onCheckedChange={() => onPress?.()}
      colors={{ contentColor: m3.onSurface }}
      modifiers={description}
    >
      {glyph}
    </IconToggleButton>
  );
}
