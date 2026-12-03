import { Box, type TextProps } from "@expo/ui/jetpack-compose";
import { padding, semantics } from "@expo/ui/jetpack-compose/modifiers";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { heading } from "@/components/native/jetpack-compose/heading";
import { Text } from "@/components/native/jetpack-compose/text";
import { Badge } from "@/components/ui/badge";

/**
 * A heading with its count badge beside it, for a `Row`: TalkBack reads
 * both as one stop ("Sources, 36").
 */
export function CountedTitle({
  title,
  count,
  typography,
  color,
}: {
  title: string;
  count: number;
  typography: NonNullable<NonNullable<TextProps["style"]>["typography"]>;
  color?: string;
}) {
  return (
    <>
      <Text
        style={{ typography }}
        color={color}
        modifiers={[
          heading(),
          semantics({ contentDescription: `${title}, ${count}` }),
        ]}
      >
        {title}
      </Text>
      <Box
        modifiers={[
          // M3's badge reads high against a centered large title.
          ...(typography === "titleLarge" ? [padding(0, 4, 0, 0)] : []),
          clearAndSetSemantics(),
        ]}
      >
        <Badge>{count}</Badge>
      </Box>
    </>
  );
}
