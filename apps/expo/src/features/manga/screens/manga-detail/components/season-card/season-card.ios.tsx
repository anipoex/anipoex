import { Button, HStack, Spacer, VStack, ZStack } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityHidden,
  accessibilityLabel,
  background,
  buttonStyle,
  clipShape,
  contentShape,
  controlSize,
  fixedSize,
  foregroundStyle,
  frame,
  glassEffect,
  lineLimit,
  onTapGesture,
  padding,
  shapes,
} from "@expo/ui/swift-ui/modifiers";
import { useRouter } from "expo-router";
import { useWindowDimensions } from "react-native";
import { Image } from "@/components/native/swift-ui/image";
import { Text, useFont } from "@/components/native/swift-ui/text";
import { Icon, Icons, sfSymbol } from "@/components/ui/icon";
import { addToPlanning } from "@/features/manga/state/planning-adds";
import { mangaHref, mangaKey } from "@/features/manga/utils/manga-key";
import { useThemeColor } from "@/hooks/use-theme-color";
import { hideWithUndo, useSeasonCard } from "./hooks/use-season-card";
import type { SeasonCardProps } from "./season-card";

/** Glass, as the tracking button above it; each row one element, a link. */
export function SeasonCard({ manga }: SeasonCardProps) {
  const card = useSeasonCard(manga);
  const router = useRouter();
  const overlay = useThemeColor("overlay");
  const buttonFont = useFont("footnote", "semibold");
  const { fontScale } = useWindowDimensions();
  // Accessibility sizes: no line limit, the text grows down instead.
  const lines = fontScale >= 1.5 ? [] : [lineLimit(2)];
  if (!card) return null;
  const { heading, rows, target } = card;
  const large = rows.length === 1 && !!target;
  const [width, height] = large ? [56, 84] : [32, 48];

  return (
    <VStack
      alignment="leading"
      spacing={12}
      modifiers={[
        padding({ all: 16 }),
        frame({ maxWidth: Infinity, alignment: "leading" }),
        glassEffect({
          glass: { variant: "regular" },
          shape: "roundedRectangle",
          cornerRadius: 24,
        }),
      ]}
    >
      <HStack>
        <Text
          textStyle="subheadline"
          weight="semibold"
          modifiers={[
            foregroundStyle("secondary"),
            accessibilityAddTraits(["isHeader"]),
          ]}
        >
          {heading}
        </Text>
        <Spacer />
        {target && (
          // A plain button hit-tests only its glyph: the frame takes the tap.
          // 44pt, drawn into the padding so the heading's row keeps its height.
          <Button
            onPress={() => hideWithUndo(target.id)}
            modifiers={[
              buttonStyle("plain"),
              padding({ vertical: -12, trailing: -12 }),
              accessibilityLabel(`Hide ${target.title}`),
            ]}
          >
            <Icon
              name={Icons.close}
              size={14 * fontScale}
              modifiers={[
                foregroundStyle("secondary"),
                frame({ width: 44, height: 44 }),
                contentShape(shapes.rectangle()),
              ]}
            />
          </Button>
        )}
      </HStack>
      {rows.map((row) => (
        <HStack
          key={row.id}
          spacing={12}
          modifiers={[
            frame({ maxWidth: Infinity, alignment: "leading" }),
            contentShape(shapes.rectangle()),
            onTapGesture(() =>
              router.push(mangaHref(mangaKey("anilist", row.id))),
            ),
            accessibilityElement("ignore"),
            accessibilityLabel(row.label),
            accessibilityAddTraits(["isLink"]),
          ]}
        >
          <ZStack
            modifiers={[
              frame({ width, height }),
              background(overlay),
              clipShape("roundedRectangle", 6),
              accessibilityHidden(),
            ]}
          >
            {row.cover && <Image source={{ uri: row.cover }} />}
          </ZStack>
          <VStack
            alignment="leading"
            spacing={2}
            modifiers={[fixedSize({ horizontal: false, vertical: true })]}
          >
            <Text textStyle="subheadline" weight="semibold" modifiers={lines}>
              {row.title}
            </Text>
            <Text
              textStyle="caption"
              modifiers={[foregroundStyle("secondary"), ...lines]}
            >
              {row.line}
            </Text>
          </VStack>
          <Spacer />
          <Icon
            name={Icons.chevronRight}
            modifiers={[foregroundStyle("tertiary")]}
          />
        </HStack>
      ))}
      {target && (
        <Button
          label="Add to Planning"
          systemImage={sfSymbol(Icons.add)}
          onPress={() => void addToPlanning(target.id)}
          modifiers={[
            buttonStyle("bordered"),
            controlSize("small"),
            buttonFont,
            // At accessibility sizes the label wraps rather than truncating.
            fixedSize({ horizontal: false, vertical: true }),
            accessibilityLabel(`Add to Planning, ${target.title}`),
          ]}
        />
      )}
    </VStack>
  );
}
