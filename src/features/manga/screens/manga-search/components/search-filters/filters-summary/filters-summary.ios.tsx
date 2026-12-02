import { Button, HStack, Spacer } from "@expo/ui/swift-ui";
import {
  buttonStyle,
  foregroundStyle,
  lineLimit,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { GUTTER } from "@/components/native/constants";
import { Text, useFont } from "@/components/native/swift-ui/text";
import { withoutFilters } from "@/features/manga/utils/search-params";
import { activeFilters } from "../utils";
import type { FiltersSummaryProps } from "./filters-summary";

export function FiltersSummary({ params, onChange }: FiltersSummaryProps) {
  const font = useFont("footnote");
  const labels = activeFilters(params, onChange).map((f) => f.label);
  if (!labels.length) return null;

  return (
    <HStack modifiers={[padding({ horizontal: GUTTER, bottom: 8 })]}>
      <Text
        textStyle="footnote"
        modifiers={[foregroundStyle("secondary"), lineLimit(1)]}
      >
        {labels.join(" · ")}
      </Text>
      <Spacer />
      <Button
        label="Clear all"
        onPress={() => onChange(withoutFilters(params))}
        modifiers={[buttonStyle("borderless"), font]}
      />
    </HStack>
  );
}
