import type { ButtonRole } from "@expo/ui/swift-ui";
import { Typography } from "panelui-native/components/typography";
import { cn } from "panelui-native/utils/cn";
import { Button } from "panelui-web/button";
import { Checkbox } from "panelui-web/checkbox";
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

/** A choice added to the confirm, handed to `onConfirm`. */
export interface DialogOption {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /**
   * Confirms with it on: an alert holds only buttons, so no checkbox.
   * @platform ios
   */
  confirmLabel: string;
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
   * Shown in place of the description while a chosen action runs: the dialog
   * stays open, its buttons disabled. Not on iOS, where a tap always closes it.
   */
  pending?: string;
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
        onConfirm: (option: boolean) => void;
        option?: DialogOption;
        role?: ButtonRole;
        actions?: never;
      }
    | {
        actions: DialogAction[];
        confirmLabel?: never;
        onConfirm?: never;
        option?: never;
        role?: never;
      }
  );

function DialogRoot(props: DialogProps) {
  const {
    children,
    title,
    description,
    className,
    open,
    onOpenChange,
    option,
    pending,
  } = props;
  const { actions, cancel } = dialogActions(props);
  // Side by side, two long labels ran over each other and swapped their clicks.
  const stacked = actions.length > 1;
  const [innerOpen, setInnerOpen] = useState(false);
  const setOpen = (next: boolean) => {
    if (open === undefined) setInnerOpen(next);
    onOpenChange?.(next);
  };

  const isOpen = !!pending || (open ?? innerOpen);
  // Kept while it closes, or the question would come back as it fades.
  const [shown, setShown] = useState(pending);
  if (isOpen && shown !== pending) setShown(pending);
  // Focusable, or the pressed button would lose the focus to the page.
  const busy = { disabled: !!shown, focusableWhenDisabled: true };

  const close = (
    <PanelDialog.Close
      render={<Button variant="outline" {...busy} />}
      onClick={cancel.onPress}
    >
      {cancel.label}
    </PanelDialog.Close>
  );

  return (
    <>
      {children && extractTrigger(children, () => setOpen(true))}
      <PanelDialog open={isOpen} onOpenChange={setOpen}>
        <PanelDialog.Content
          showClose={!shown}
          blur
          className={cn("glass-sheet!", className)}
        >
          <PanelDialog.Header
            title={title}
            description={shown ?? description}
          />
          {option && (
            // biome-ignore lint/a11y/noLabelWithoutControl: its Checkbox.
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <Checkbox
                label={option.label}
                checked={option.checked}
                onCheckedChange={option.onCheckedChange}
              />
              <Typography type="body-sm">{option.label}</Typography>
            </label>
          )}
          <PanelDialog.Footer className={cn(stacked && "grid! grid-cols-1")}>
            {!stacked && close}
            {actions.map((action) => (
              <PanelDialog.Close
                key={action.label}
                render={
                  <Button
                    {...busy}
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
