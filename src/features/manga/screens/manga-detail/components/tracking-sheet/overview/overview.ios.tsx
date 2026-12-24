import { Button, Divider, HStack, ScrollView, VStack } from "@expo/ui/swift-ui";
import {
  buttonStyle,
  disabled,
  fixedSize,
  font,
  foregroundStyle,
  frame,
  glassEffect,
  lineLimit,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { useBreakpoint } from "panelui-native/hooks/use-breakpoint";
import { SheetHeader } from "@/components/blocks/sheet-header";
import { Text } from "@/components/native/swift-ui/text";
import { Icons } from "@/components/ui/icon";
import { MANGA_STATUSES } from "@/features/manga/constants";
import { useThemeColor } from "@/hooks/use-theme-color";
import { formatDate } from "@/utils/utils";
import type { OverviewProps } from "./overview";
import { removeItem } from "./utils/remove-item";

interface CellProps {
  value: string | number | null | undefined;
  /** The field's name, dimmed, while it has no value. */
  placeholder: string;
  onPress: () => void;
  isDisabled?: boolean;
}

/** Borderless, an even share of its row; the label wears the tint. */
function Cell({ value, placeholder, onPress, isDisabled = false }: CellProps) {
  return (
    <Button
      onPress={onPress}
      modifiers={[
        buttonStyle("borderless"),
        frame({ maxWidth: Infinity }),
        disabled(isDisabled),
      ]}
    >
      <Text
        modifiers={[
          ...(value ? [] : [foregroundStyle("secondary")]),
          lineLimit(1),
          padding({ vertical: 12 }),
        ]}
      >
        {value || placeholder}
      </Text>
    </Button>
  );
}

/** A Liquid Glass grid of the entry's fields, under the title and its menu. */
export function Overview({
  title,
  form,
  onEdit,
  onRemove,
  canRemove,
  removing,
  canScore,
  saved,
  removalNote,
  trackers,
}: OverviewProps) {
  const { isLandscape } = useBreakpoint();
  const muted = useThemeColor("muted");

  return (
    <VStack alignment="leading" spacing={0}>
      <SheetHeader
        title={title}
        actions={[
          {
            icon: Icons.more,
            label: "More actions",
            menu: [removeItem(onRemove, !canRemove || removing, removalNote)],
          },
        ]}
      />

      {/* Hugs the grid in a fit-to-contents sheet; landscape wants the
          greed. */}
      <ScrollView
        modifiers={isLandscape ? [] : [fixedSize({ vertical: true })]}
      >
        <VStack
          spacing={0}
          modifiers={[
            frame({ maxWidth: Infinity }),
            glassEffect({
              glass: { variant: "regular", tint: muted },
              shape: "roundedRectangle",
              cornerRadius: 24,
            }),
            padding({ horizontal: 16, bottom: 16 }),
          ]}
        >
          <HStack spacing={0}>
            <Cell
              value={form.status && MANGA_STATUSES[form.status]}
              placeholder="Status"
              onPress={() => onEdit("status")}
            />
            <Divider />
            <Cell
              value={form.progress}
              placeholder="Progress"
              onPress={() => onEdit("progress")}
            />
            <Divider />
            <Cell
              value={form.score}
              placeholder="Score"
              onPress={() => onEdit("score")}
              isDisabled={!canScore}
            />
          </HStack>
          <Divider />
          <HStack spacing={0}>
            <Cell
              value={formatDate(form.startedAt)}
              placeholder="Start date"
              onPress={() => onEdit("startedAt")}
            />
            <Divider />
            <Cell
              value={formatDate(form.completedAt)}
              placeholder="Finish date"
              onPress={() => onEdit("completedAt")}
            />
          </HStack>
          <Divider />
          <Cell
            value={form.customLists.join(", ")}
            placeholder="Custom lists"
            onPress={() => onEdit("customLists")}
          />
        </VStack>
        {saved && (
          <Text
            modifiers={[
              font({ size: 13 }),
              foregroundStyle("secondary"),
              frame({ maxWidth: Infinity }),
              padding({ horizontal: 16, bottom: 12 }),
            ]}
          >
            {saved}
          </Text>
        )}
        {trackers}
      </ScrollView>
    </VStack>
  );
}
