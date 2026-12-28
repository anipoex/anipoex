import { Button, HStack, Spacer, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityHidden,
  accessibilityLabel,
  accessibilityValue,
  buttonBorderShape,
  buttonStyle,
  contentShape,
  disabled as disabledModifier,
  foregroundStyle,
  frame,
  glassEffect,
  labelStyle,
  lineLimit,
  padding,
  shapes,
  zIndex,
} from "@expo/ui/swift-ui/modifiers";
import { Text } from "@/components/native/swift-ui/text";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { Loader } from "@/components/ui/loader";
import { Menu } from "@/components/ui/menu";
import { useThemeColor } from "@/hooks/use-theme-color";
import type { SheetHeaderAction, SheetHeaderProps } from "./sheet-header";

// A plain button only takes taps on its label: it fills its slot in the group.
const GROUP_SLOT = [
  frame({ width: 40, height: 40 }),
  contentShape(shapes.rectangle()),
];

// A glass button's circle, for a menu, whose label can't be a button.
const CIRCLE_SLOT = [
  frame({ width: 44, height: 44 }),
  contentShape(shapes.circle()),
  glassEffect({
    glass: { variant: "regular", interactive: true },
    shape: "circle",
  }),
];

/** One action is a glass circle; two or more share one glass capsule. */
export function SheetHeader({
  title,
  count,
  subtitle,
  actions = [],
  accessory,
  children,
}: SheetHeaderProps) {
  const [only] = actions;

  return (
    <VStack alignment="leading" spacing={2} modifiers={[padding({ all: 16 })]}>
      {/* Over `children`, whose 44pt tap area can reach up into it. */}
      <HStack
        alignment={subtitle == null ? "center" : "top"}
        spacing={8}
        modifiers={[zIndex(1)]}
      >
        <VStack alignment="leading" spacing={2}>
          <HStack spacing={8}>
            <Text
              textStyle="title3"
              weight="semibold"
              modifiers={[
                lineLimit(2),
                accessibilityAddTraits(["isHeader"]),
                ...(count == null
                  ? []
                  : [accessibilityLabel(`${title}, ${count}`)]),
              ]}
            >
              {title}
            </Text>
            {count != null && (
              <HStack modifiers={[accessibilityHidden(true)]}>
                <Badge>{count}</Badge>
              </HStack>
            )}
          </HStack>
          {typeof subtitle === "string" ? (
            <Text
              textStyle="subheadline"
              modifiers={[foregroundStyle("secondary")]}
            >
              {subtitle}
            </Text>
          ) : (
            subtitle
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
        {accessory}
      </HStack>
      {children}
    </VStack>
  );
}

function ActionButton({
  action: { icon, label, onPress, menu, selected, disabled, loading },
  grouped,
}: {
  action: SheetHeaderAction;
  grouped: boolean;
}) {
  // The theme's primary: SwiftUI's "primary" is the label color.
  const primary = useThemeColor("primary");
  const tint = selected ? primary : "secondary";
  const a11y = [
    accessibilityLabel(label),
    ...(disabled ? [disabledModifier(true)] : []),
    ...(selected === undefined
      ? []
      : [accessibilityValue(selected ? "On" : "Off")]),
  ];
  // The menu's label is the icon itself, as SwiftUI's own toolbar: a button
  // label would nest a second, unlabeled button for VoiceOver.
  if (menu) {
    return (
      <Menu items={menu}>
        <Icon
          name={icon}
          color="inherit"
          modifiers={[
            ...(grouped ? GROUP_SLOT : CIRCLE_SLOT),
            foregroundStyle(tint),
            ...a11y,
          ]}
        />
      </Menu>
    );
  }
  const slot = grouped ? GROUP_SLOT : [frame({ width: 20, height: 20 })];
  return (
    <Button
      onPress={loading ? undefined : onPress}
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
      {loading ? (
        // The icon's slot, so the group never resizes.
        <HStack modifiers={[...slot, accessibilityHidden(true)]}>
          <Loader size="sm" />
        </HStack>
      ) : (
        <Icon name={icon} color="inherit" modifiers={slot} />
      )}
    </Button>
  );
}
