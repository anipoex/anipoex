import { Typography } from "panelui-native/components/typography";
import { Button } from "panelui-web/button";
import { Field } from "panelui-web/field";
import { Input } from "panelui-web/input";
import { Sheet } from "panelui-web/sheet";
import { Textarea } from "panelui-web/textarea";
import { useEffect, useState } from "react";
import { SheetHeader } from "@/components/blocks/sheet-header";
import { BottomSheet, SHEET_CLOSE_MS } from "@/components/ui/bottom-sheet";
import { Dialog } from "@/components/ui/dialog";
import { THREAD_LIMITS } from "@/features/manga/utils/threads";
import { useNewThread } from "./hooks/use-new-thread";

const LABELS = { title: "Title", body: "Post" };

/** A new thread on the manga under it: a title, a post, then Post. */
export function NewThreadSheet() {
  const thread = useNewThread();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(true);
  }, []);

  const leave = () => {
    // A second dismiss while it closes would go back twice.
    if (!open) return;
    setOpen(false);
    // shortcut: the sheet has no close-end event; leave once it's down.
    setTimeout(thread.close, SHEET_CLOSE_MS);
  };
  const close = thread.guard(leave);

  return (
    <BottomSheet
      isPresented={open}
      onDismiss={close}
      snapPoints={["full"]}
      snapPointsDirection="bottom"
    >
      <SheetHeader title="New thread" />
      <form
        noValidate
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          thread.send();
        }}
      >
        <Sheet.Body className="flex min-w-0! flex-col gap-4 px-4 pb-0">
          <Field>
            <Field.Label>{LABELS.title}</Field.Label>
            <Input
              value={thread.title}
              maxLength={THREAD_LIMITS.title[1]}
              onChange={(event) => thread.setTitle(event.target.value)}
              autoFocus
            />
          </Field>
          <Field>
            <Field.Label>{LABELS.body}</Field.Label>
            <Textarea
              value={thread.body}
              maxLength={THREAD_LIMITS.body[1]}
              minRows={6}
              maxRows={14}
              onChange={(event) => thread.setBody(event.target.value)}
            />
          </Field>
          <Typography type="body-xs" muted aria-live="polite">
            {thread.hint ?? ""}
          </Typography>
        </Sheet.Body>
        <Sheet.Footer className="flex-row justify-end gap-2 p-4">
          <Button type="button" variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" disabled={!thread.canSend}>
            {thread.sending ? "Posting…" : "Post"}
          </Button>
        </Sheet.Footer>
      </form>
      <Dialog {...thread.dialog} />
    </BottomSheet>
  );
}
