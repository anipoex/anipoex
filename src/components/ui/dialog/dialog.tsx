import type { ButtonRole } from "@expo/ui/swift-ui";
import { cn } from "panelui-native/utils/cn";
import { Button } from "panelui-web/button";
import { Dialog as PanelDialog } from "panelui-web/dialog";
import { type ReactElement, useState } from "react";
import { extractTrigger, Trigger } from "./trigger";
import { dialogActions } from "./utils";

export interface DialogAction {
  label: string;
  onPress: () => void;
  /**
   * iOS's roles; web and Android show `destructive` and `cancel`, the rest as
   * normal actions.
   */
  role?: ButtonRole;
}

interface DialogBaseProps {
  /** A single `Dialog.Trigger` wrapping the element that opens the dialog. */
  children?: ReactElement;
  title: string;
  description?: string;
  cancelLabel?: string;
  className?: string;
  /** For an opener that can't be a `Trigger`, like a menu row. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /**
   * A centered `Alert` instead of the action-sheet `ConfirmationDialog`.
   * @platform ios
   */
  alert?: boolean;
}

/**
 * One confirm action, or several `actions`; each closes the dialog before it
 * runs. A `cancel` one replaces the built-in Cancel.
 */
export type DialogProps = DialogBaseProps &
  (
    | {
        confirmLabel: string;
        onConfirm: () => void;
        role?: ButtonRole;
        actions?: never;
      }
    | {
        actions: DialogAction[];
        confirmLabel?: never;
        onConfirm?: never;
        role?: never;
      }
  );

function DialogRoot(props: DialogProps) {
  const { children, title, description, className, open, onOpenChange } = props;
  const { actions, cancel } = dialogActions(props);
  // Side by side, two long labels ran over each other and swapped their clicks.
  const stacked = actions.length > 1;
  const [innerOpen, setInnerOpen] = useState(false);
  const setOpen = (next: boolean) => {
    if (open === undefined) setInnerOpen(next);
    onOpenChange?.(next);
  };

  const close = (
    <PanelDialog.Close
      render={<Button variant="outline" />}
      onClick={cancel.onPress}
    >
      {cancel.label}
    </PanelDialog.Close>
  );

  return (
    <>
      {children && extractTrigger(children, () => setOpen(true))}
      <PanelDialog open={open ?? innerOpen} onOpenChange={setOpen}>
        <PanelDialog.Content blur className={cn("glass-sheet!", className)}>
          <PanelDialog.Header title={title} description={description} />
          <PanelDialog.Footer className={cn(stacked && "grid! grid-cols-1")}>
            {!stacked && close}
            {actions.map((action) => (
              <PanelDialog.Close
                key={action.label}
                render={
                  <Button
                    variant={
                      action.role === "destructive" ? "destructive" : "default"
                    }
                    className={cn(
                      stacked && "h-auto! min-h-11 py-2 whitespace-normal",
                    )}
                  />
                }
                onClick={action.onPress}
              >
                {action.label}
              </PanelDialog.Close>
            ))}
            {stacked && close}
          </PanelDialog.Footer>
        </PanelDialog.Content>
      </PanelDialog>
    </>
  );
}

/** @see https://panelui.dev/docs/web/components/dialog */
export const Dialog = Object.assign(DialogRoot, { Trigger });
