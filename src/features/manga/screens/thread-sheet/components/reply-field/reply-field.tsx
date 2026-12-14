import { Typography } from "panelui-native/components/typography";
import { Button } from "panelui-web/button";
import { Textarea } from "panelui-web/textarea";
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
  /** Said instead of the field: signed out, or a locked thread. */
  notice?: string;
  /** The field took focus: the sheet goes full height. */
  onFocus?: () => void;
}

/** The thread's reply field, pinned under its list. */
export function ReplyField({
  target,
  status,
  online,
  focusKey,
  onSend,
  onCancel,
  notice,
  onFocus,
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
  });
  const copy = fieldCopy(target, status, online);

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
    <form
      noValidate
      className="border-border border-t px-4 pt-2 pb-4"
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      {copy.bar && (
        <View className="flex-row items-center gap-2 pb-1">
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
      <View className="flex-row items-end gap-1">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          shape="pill"
          aria-label="Add a spoiler"
          title="Add a spoiler"
          onClick={spoiler}
        >
          <Icon name={Icons.spoiler} />
        </Button>
        <Textarea
          ref={field}
          aria-label={copy.placeholder}
          placeholder={copy.placeholder}
          value={text}
          maxLength={MAX_LENGTH}
          minRows={1}
          maxRows={6}
          className="flex-1"
          onFocus={onFocus}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // Enter sends, Shift+Enter starts a line, as in a chat.
            if (event.key !== "Enter" || event.shiftKey) return;
            if (event.nativeEvent.isComposing) return;
            event.preventDefault();
            void send();
          }}
        />
        <Button
          type="submit"
          size="icon"
          shape="pill"
          aria-label={copy.send}
          disabled={!canSend}
        >
          {status === "sending" ? (
            <Loader size="sm" />
          ) : (
            <Icon name={Icons.send} />
          )}
        </Button>
      </View>
      {copy.status && (
        <View className="flex-row items-center gap-1 pt-1" aria-live="polite">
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
    </form>
  );
}
