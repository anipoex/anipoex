import {
  AlertDialog,
  Checkbox,
  Column,
  Row,
  TextButton,
} from "@expo/ui/jetpack-compose";
import {
  fillMaxWidth,
  padding,
  toggleable,
} from "@expo/ui/jetpack-compose/modifiers";
import { useState } from "react";
import { Text } from "@/components/native/jetpack-compose/text";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { EnsureHost } from "../host";
import type { DialogAction, DialogProps } from "./dialog";
import { extractTrigger, Trigger } from "./trigger";
import { dialogActions } from "./utils";

const LABEL = { typography: "labelLarge" } as const;

/**
 * M3's dialog: every action is a text button, in the error color when it
 * destroys something.
 *
 * @see https://docs.expo.dev/versions/latest/sdk/ui/jetpack-compose/alertdialog/
 */
function DialogRoot(props: DialogProps) {
  const { children, title, description, open, onOpenChange, option, pending } =
    props;
  const [uncontrolled, setUncontrolled] = useState(false);
  const isOpen = !!pending || (open ?? uncontrolled);
  const setOpen = onOpenChange ?? setUncontrolled;
  const m3 = useThemeM3Colors();
  const { actions, cancel } = dialogActions(props);
  const run = (action: DialogAction) => () => {
    setOpen(false);
    action.onPress();
  };

  return (
    <EnsureHost matchContents>
      {children && extractTrigger(children, () => setOpen(true))}
      {isOpen && (
        <AlertDialog onDismissRequest={() => setOpen(false)}>
          <AlertDialog.Title>
            <Text style={{ typography: "headlineSmall" }}>{title}</Text>
          </AlertDialog.Title>
          {(pending || description || option) && (
            <AlertDialog.Text>
              <Column verticalArrangement={{ spacedBy: 8 }}>
                {(pending || description) && (
                  <Text
                    style={{ typography: "bodyMedium" }}
                    color={m3.onSurfaceVariant}
                  >
                    {pending ?? description}
                  </Text>
                )}
                {option && (
                  <Row
                    verticalAlignment="center"
                    horizontalArrangement={{ spacedBy: 12 }}
                    modifiers={[
                      fillMaxWidth(),
                      toggleable(
                        option.checked,
                        () => option.onCheckedChange(!option.checked),
                        { role: "checkbox" },
                      ),
                      padding(0, 12, 0, 12),
                    ]}
                  >
                    <Checkbox value={option.checked} />
                    <Text style={{ typography: "bodyMedium" }}>
                      {option.label}
                    </Text>
                  </Row>
                )}
              </Column>
            </AlertDialog.Text>
          )}
          <AlertDialog.DismissButton>
            <TextButton enabled={!pending} onClick={run(cancel)}>
              <Text style={LABEL}>{cancel.label}</Text>
            </TextButton>
          </AlertDialog.DismissButton>
          {/* M3 flows every button in the slot onto the action row. */}
          <AlertDialog.ConfirmButton>
            {actions.map((action) => (
              <TextButton
                key={action.label}
                enabled={!pending}
                onClick={run(action)}
                colors={
                  action.role === "destructive"
                    ? { contentColor: m3.error }
                    : {}
                }
              >
                <Text style={LABEL}>{action.label}</Text>
              </TextButton>
            ))}
          </AlertDialog.ConfirmButton>
        </AlertDialog>
      )}
    </EnsureHost>
  );
}

export const Dialog = Object.assign(DialogRoot, { Trigger });
