import { Column, Row } from "@expo/ui/jetpack-compose";
import {
  clip,
  horizontalScroll,
  paddingAll,
  Shapes,
  selectable,
  selectableGroup,
  semantics,
} from "@expo/ui/jetpack-compose/modifiers";
import { useValue } from "@legendapp/state/react";
import { memo } from "react";
import { ScopedTheme } from "uniwind";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { Text } from "@/components/native/jetpack-compose/text";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { useThemeMode } from "@/hooks/use-theme-mode";
import { settings$ } from "@/state/settings";
import { familyTheme, THEME_FAMILIES, type ThemeFamilyId } from "@/state/theme";
import { PalettePreview } from "./palette-preview";

/** Every palette as a card painted in it; picking one sets the app's. */
export function PaletteRail() {
  return (
    // shortcut: the third card already starts partly off-screen on a phone;
    // scroll the chosen one into view when there are more families.
    <Row
      horizontalArrangement={{ spacedBy: 12 }}
      modifiers={[selectableGroup(), horizontalScroll(), paddingAll(16)]}
    >
      {THEME_FAMILIES.map((entry) => (
        <PaletteCard key={entry.id} id={entry.id} name={entry.name} />
      ))}
    </Row>
  );
}

const PaletteCard = memo(function PaletteCard({
  id,
  name,
}: {
  id: ThemeFamilyId;
  name: string;
}) {
  const theme = familyTheme(id, useThemeMode());
  const selected = useValue(() => settings$.theme.family.get() === id);

  return (
    // One named TalkBack radio: the chosen card's merge left its name apart.
    <Column
      horizontalAlignment="center"
      verticalArrangement={{ spacedBy: 8 }}
      modifiers={[
        semantics({ contentDescription: name }),
        clip(Shapes.RoundedCorner(12)),
        selectable(
          selected,
          () => settings$.theme.family.set(id),
          "radioButton",
        ),
      ]}
    >
      <ScopedTheme theme={theme}>
        <PalettePreview selected={selected} />
      </ScopedTheme>
      <Name name={name} selected={selected} />
    </Column>
  );
});

/** Apart from the card: it reads the app's colors, which a pick changes. */
function Name({ name, selected }: { name: string; selected: boolean }) {
  const m3 = useThemeM3Colors();

  return (
    <Text
      style={{ typography: "labelLarge" }}
      color={selected ? m3.primary : m3.onSurfaceVariant}
      modifiers={[clearAndSetSemantics()]}
    >
      {name}
    </Text>
  );
}
