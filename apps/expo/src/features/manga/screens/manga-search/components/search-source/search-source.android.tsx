import { Box, Column } from "@expo/ui/jetpack-compose";
import { fillMaxWidth, padding } from "@expo/ui/jetpack-compose/modifiers";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GUTTER } from "@/components/native/constants";
import { ButtonGroup } from "@/components/native/jetpack-compose/button-group";
import { withSource } from "@/features/manga/utils/search-params";
import { SOURCES } from "./constants";
import type { SearchSourceProps } from "./search-source";

/** A connected group, as iOS's segmented control. */
export function SearchSource({
  params,
  onChange,
  children,
}: SearchSourceProps) {
  const insets = useSafeAreaInsets();
  if (params.recommended || params.link) return children;
  const selected = SOURCES.findIndex((s) => s.source === params.source);
  return (
    <Column verticalArrangement={{ spacedBy: 8 }}>
      <Box
        modifiers={[
          fillMaxWidth(),
          padding(GUTTER + insets.left, 0, GUTTER + insets.right, 0),
        ]}
      >
        <ButtonGroup
          options={SOURCES.map((s) => s.label)}
          // No group label in M3's ButtonGroup: each button says what it picks.
          descriptions={SOURCES.map((s) => `Search on ${s.label}`)}
          selected={[selected]}
          // A tap on the chosen one reports an uncheck: keep its filters.
          onChange={(index, checked) =>
            checked && onChange(withSource(params, SOURCES[index].source))
          }
          modifiers={[fillMaxWidth()]}
        />
      </Box>
      {children}
    </Column>
  );
}
