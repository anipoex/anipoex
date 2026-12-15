import { Button, HStack, Spacer, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityLabel,
  accessibilityValue,
  buttonBorderShape,
  buttonStyle,
  contentShape,
  foregroundStyle,
  frame,
  glassEffect,
  labelStyle,
  lineLimit,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { Text } from "@/components/native/swift-ui/text";
import { Icon } from "@/components/ui/icon";
import { Menu } from "@/components/ui/menu";
import type { SheetHeaderAction, SheetHeaderProps } from "./sheet-header";

// A plain button only takes taps on its label: it fills its slot in the group.
const GROUP_SLOT = [
  frame({ width: 40, height: 40 }),
  contentShape(shapes.rectangle()),
];

/** One action is a glass circle; two or more share one glass capsule. */
export function SheetHeader({
  title,
  subtitle,
  actions = [],
}: SheetHeaderProps) {
  const [only] = actions;

  return (
    <HStack alignment="top" spacing={8} modifiers={[padding({ all: 16 })]}>
      <VStack alignment="leading" spacing={2}>
        <Text
          textStyle="title3"
          weight="semibold"
          modifiers={[lineLimit(2), accessibilityAddTraits(["isHeader"])]}
        >
          {title}
        </Text>
        {subtitle != null && (
          <Text
            textStyle="subheadline"
            modifiers={[foregroundStyle("secondary")]}
          >
            {subtitle}
          </Text>
        )}
      </VStack>
      <Spacer />
      {actions.length === 1 ? (
        <ActionButton action={only} grouped={false} />
      ) : actions.length > 1 ? (
        <HStack
          spacing={0}
          modifiers={[
            padding({ horizontal: 2 }),
            glassEffect({
              glass: { variant: "regular", interactive: true },
              shape: "capsule",
            }),
          ]}
        >
          {actions.map((action) => (
            <ActionButton key={action.label} action={action} grouped />
          ))}
        </HStack>
      ) : null}
    </HStack>
  );
}

function ActionButton({
  action: { icon, label, onPress, menu, selected },
  grouped,
}: {
  action: SheetHeaderAction;
  grouped: boolean;
}) {
  const tint = selected ? "primary" : "secondary";
  const a11y = [
    accessibilityLabel(label),
    ...(selected === undefined
      ? []
      : [accessibilityValue(selected ? "On" : "Off")]),
  ];
  // In a group the menu's label is the icon itself, as SwiftUI's own toolbar.
  if (menu && grouped) {
    return (
      <Menu items={menu}>
        <Icon
          name={icon}
          color="inherit"
          modifiers={[...GROUP_SLOT, foregroundStyle(tint), ...a11y]}
        />
      </Menu>
    );
  }
  const button = (
    <Button
      onPress={menu ? undefined : onPress}
      modifiers={[
        ...(grouped
          ? [buttonStyle("plain")]
          : [
              buttonStyle("glass"),
              buttonBorderShape("circle"),
              labelStyle("iconOnly"),
            ]),
        foregroundStyle(tint),
        ...a11y,
      ]}
    >
      <Icon
        name={icon}
        color="inherit"
        modifiers={grouped ? GROUP_SLOT : [frame({ width: 20, height: 20 })]}
      />
    </Button>
  );

  return menu ? <Menu items={menu}>{button}</Menu> : button;
}
