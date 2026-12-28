import { ExtendedFloatingActionButton, Row } from "@expo/ui/jetpack-compose";
import { semantics } from "@expo/ui/jetpack-compose/modifiers";
import { useValue } from "@legendapp/state/react";
import { useIsFocused } from "expo-router";
import { clearAndSetSemantics } from "@/components/native/jetpack-compose/clear-and-set-semantics";
import { Text } from "@/components/native/jetpack-compose/text";
import { Badge } from "@/components/ui/badge";
import { Icon, Icons } from "@/components/ui/icon";
import { useToastInset } from "@/components/ui/toast";
import {
  CONTINUE_LABEL,
  chapterBadge,
  continueDescription,
} from "@/features/manga/utils/continue-label";
import type { ContinueButtonProps } from "./continue-button";

/** Its 16 dp margin, the FAB's 56 dp and 8 dp over it. */
const TOAST_INSET = 80;

export function ContinueButton({
  continue$,
  onPress,
  expanded = true,
}: ContinueButtonProps) {
  const action = useValue(continue$);
  const focused = useIsFocused();
  useToastInset(action && focused ? TOAST_INSET : 0);
  if (!action) return null;
  const label = CONTINUE_LABEL[action.kind];
  const badge = chapterBadge(action.chapter?.number);

  return (
    <ExtendedFloatingActionButton
      expanded={expanded}
      onClick={onPress}
      // The visible "c.N" reads badly, so the button says "chapter N" in both
      // states and its text row is hidden from TalkBack.
      modifiers={[
        semantics({ contentDescription: continueDescription(action, label) }),
      ]}
    >
      <ExtendedFloatingActionButton.Icon>
        <Icon
          name={action.kind === "pick" ? Icons.search : Icons.play}
          size={24}
          color="inherit"
        />
      </ExtendedFloatingActionButton.Icon>
      <ExtendedFloatingActionButton.Text>
        <Row
          verticalAlignment="center"
          horizontalArrangement={{ spacedBy: 8 }}
          modifiers={[clearAndSetSemantics()]}
        >
          <Text>{label}</Text>
          {badge && <Badge color="primary">{badge}</Badge>}
        </Row>
      </ExtendedFloatingActionButton.Text>
    </ExtendedFloatingActionButton>
  );
}
