import { Typography } from "panelui-native/components/typography";
import { Button } from "panelui-web/button";
import { Prompt } from "panelui-web/prompt";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { Icon, Icons } from "@/components/ui/icon";
import { Loader } from "@/components/ui/loader";
import { wrapSpoiler } from "@/features/manga/utils/threads";
import type { SendStatus, Target } from "../../hooks/use-thread-writing";
import { useDraft } from "./hooks/use-draft";
import { fieldCopy, MAX_LENGTH } from "./utils";

export interface ReplyFieldProps {
  target: Target;
  status: SendStatus;
  online: boolean;
  /** Changes when Reply or Edit is tapped: the field takes focus. */
  focusKey: number;
  /** True once sent: the field empties. */
  onSend: (text: string) => Promise<boolean>;
  /** Drops the reply or edit target; the draft stays. */
  onCancel: () => void;
  /** Whether the field holds text, so the sheet asks before closing. */
  onDrafted: (drafted: boolean) => void;
  /** Said instead of the field: signed out, or a locked thread. */
  notice?: string;
}

/** The thread's reply field, pinned under its list. */
export function ReplyField({
  target,
  status,
  online,
  focusKey,
  onSend,
  onCancel,
  onDrafted,
  notice,
}: ReplyFieldProps) {
  const [text, setText] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const { send, canSend } = useDraft({
    target,
    status,
    online,
    text,
    setText,
    onSend,
    onDrafted,
  });
  const copy = fieldCopy(target, status, online);
  // Prompt empties itself on submit; the draft empties only once AniList has it.
  const submitted = useRef(false);

  useEffect(() => {
    if (focusKey) field.current?.focus();
  }, [focusKey]);

  if (notice)
    return (
      <View className="border-border flex-row items-center gap-2 border-t p-4">
        <Icon name={Icons.lock} size={16} muted />
        <Typography type="body-sm" muted className="flex-1">
          {notice}
        </Typography>
      </View>
    );

  const spoiler = () => {
    const input = field.current;
    const next = wrapSpoiler(
      text,
      input?.selectionStart ?? text.length,
      input?.selectionEnd ?? text.length,
    );
    setText(next.text);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(next.cursor, next.cursor);
    });
  };

  return (
    <Prompt
      value={text}
      onValueChange={(next) => {
        if (submitted.current) submitted.current = false;
        else setText(next);
      }}
      onSubmit={() => {
        submitted.current = true;
        // Enter submits past Submit's `disabled`, offline included.
        if (canSend) void send();
      }}
      status={status === "failed" ? "error" : "idle"}
      maxFiles={0}
      aria-busy={status === "sending"}
      // No files go to AniList: Prompt would drop a paste's text with its file.
      onPasteCapture={(event) => {
        if (event.clipboardData.files.length > 0) event.stopPropagation();
      }}
      onDragOverCapture={(event) => {
        if (event.dataTransfer.types.includes("Files")) event.stopPropagation();
      }}
      onDropCapture={(event) => {
        if (event.dataTransfer.files.length === 0) return;
        event.stopPropagation();
        event.preventDefault();
      }}
      className="border-border border-t p-4"
    >
      {copy.bar && (
        <View className="flex-row items-center gap-2 pb-2">
          <Icon
            name={target.kind === "edit" ? Icons.edit : Icons.reply}
            size={14}
            muted
          />
          <Typography type="body-sm" muted numberOfLines={1} className="flex-1">
            {copy.bar}
          </Typography>
          <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            shape="pill"
            aria-label={copy.cancel}
            onClick={onCancel}
          >
            <Icon name={Icons.close} size={16} />
          </Button>
        </View>
      )}
      <Prompt.Field layout="inline">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          shape="pill"
          className="size-10"
          aria-label="Add a spoiler"
          title="Add a spoiler"
          onClick={spoiler}
        >
          <Icon name={Icons.spoiler} />
        </Button>
        <Prompt.Textarea
          ref={field}
          aria-label={copy.placeholder}
          placeholder={copy.placeholder}
          maxLength={MAX_LENGTH}
          minRows={1}
          maxRows={6}
          onKeyDown={(event) => {
            // No files go to AniList: keep ⌘U / Ctrl+U from opening a picker.
            if (
              (event.metaKey || event.ctrlKey) &&
              event.key.toLowerCase() === "u"
            )
              event.preventDefault();
          }}
        />
        <Button
          type="submit"
          size="icon"
          shape="pill"
          className="size-10"
          aria-label={copy.send}
          disabled={!canSend}
        >
          {status === "sending" ? (
            <Loader size="sm" />
          ) : (
            <Icon name={Icons.send} />
          )}
        </Button>
      </Prompt.Field>
      {copy.status && (
        <View className="flex-row items-center gap-1 pt-2" aria-live="polite">
          <Typography
            type="body-xs"
            className={
              status === "failed" ? "text-destructive" : "text-muted-foreground"
            }
          >
            {copy.status}
          </Typography>
          {status === "failed" && online && (
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto p-0"
              onClick={() => void send()}
            >
              Retry
            </Button>
          )}
        </View>
      )}
    </Prompt>
  );
}
