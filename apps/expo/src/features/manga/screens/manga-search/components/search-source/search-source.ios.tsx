import { Picker, VStack } from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  padding,
  pickerStyle,
  tag,
} from "@expo/ui/swift-ui/modifiers";
import { GUTTER } from "@/components/native/constants";
import { Text } from "@/components/native/swift-ui/text";
import { withSource } from "@/features/manga/utils/search-params";
import { SOURCES } from "./constants";
import type { SearchSourceProps } from "./search-source";

/** A segmented control over the grid. */
export function SearchSource({
  params,
  onChange,
  children,
}: SearchSourceProps) {
  if (params.recommended || params.link) return children;
  return (
    <VStack alignment="leading" spacing={0}>
      <Picker
        selection={params.source ?? "anilist"}
        onSelectionChange={(value) =>
          onChange(
            withSource(params, SOURCES.find((s) => s.value === value)?.source),
          )
        }
        modifiers={[
          pickerStyle("segmented"),
          accessibilityLabel("Search on"),
          padding({ horizontal: GUTTER, bottom: 8 }),
        ]}
      >
        {SOURCES.map(({ value, label }) => (
          <Text key={value} modifiers={[tag(value)]}>
            {label}
          </Text>
        ))}
      </Picker>
      {children}
    </VStack>
  );
}
