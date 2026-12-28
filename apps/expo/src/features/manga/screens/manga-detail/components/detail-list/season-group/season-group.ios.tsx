import { Button, HStack, List, Spacer } from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityValue,
  buttonStyle,
} from "@expo/ui/swift-ui/modifiers";
import { useDeferredValue, useState } from "react";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
import { Text } from "@/components/native/swift-ui/text";
import { Badge } from "@/components/ui/badge";
import { Icon, Icons } from "@/components/ui/icon";
import { ChapterItem } from "../../chapter-item";
import { NO_INSETS } from "../constants";
import type { SeasonGroupProps } from "./season-group";

/**
 * Another season's rows, closed under a header. Its open state is its own: in
 * the list, a toggle re-ran every chapter row's callback.
 */
export function SeasonGroup({
  title,
  chapters,
  children,
  ...item
}: SeasonGroupProps) {
  const [open, setOpen] = useState(false);
  // The rows, after the chevron.
  const shown = useDeferredValue(open);

  return (
    <>
      {/* Not a DisclosureGroup: its row is a stateless heading of its own, a
          state on the label made a second element and on it reached the rows. */}
      <Button
        onPress={() => setOpen(!open)}
        modifiers={[
          buttonStyle("plain"),
          accessibilityAddTraits(["isHeader", "isButton"]),
          accessibilityValue(open ? "Expanded" : "Collapsed"),
        ]}
      >
        <HStack spacing={8} modifiers={ROW_FILL}>
          <Text>{title}</Text>
          <Badge>{chapters.length}</Badge>
          <Spacer />
          <Icon
            name={open ? Icons.chevronDown : Icons.chevronRight}
            size={14}
            muted
          />
        </HStack>
      </Button>
      {/* Mounted only while open: most never open it. */}
      {shown && (
        <List.ForEach
          data={chapters}
          keyExtractor={(chapter) => String(chapter.id)}
          modifiers={[NO_INSETS]}
        >
          {({ item: chapter }) => <ChapterItem chapter={chapter} {...item} />}
        </List.ForEach>
      )}
      {children}
    </>
  );
}
