import { useEffect, useRef } from "react";
import type { SendStatus, Target } from "../../../hooks/use-thread-writing";

/**
 * The draft's life: an edit fills it with the comment, a send empties it once
 * AniList has it, and a failed one keeps it for Retry.
 */
export function useDraft({
  target,
  status,
  online,
  text,
  setText,
  onSend,
  onDrafted,
}: {
  target: Target;
  status: SendStatus;
  online: boolean;
  text: string;
  setText: (text: string) => void;
  onSend: (text: string) => Promise<boolean>;
  onDrafted: (drafted: boolean) => void;
}) {
  const editing = target.kind === "edit" ? target : undefined;
  const typed = useRef(text);
  useEffect(() => {
    typed.current = text;
  });
  // The draft as an edit found it: switching edits keeps it, ending one
  // brings it back, so an old comment never goes out as new.
  const draft = useRef<string | undefined>(undefined);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs only when another comment is opened for editing.
  useEffect(() => {
    if (editing) {
      draft.current ??= typed.current;
      setText(editing.text);
    } else if (draft.current !== undefined) {
      setText(draft.current);
      draft.current = undefined;
    }
  }, [editing?.id]);

  const drafted = text.trim() !== "";
  useEffect(() => onDrafted(drafted), [drafted, onDrafted]);

  return {
    canSend: online && status !== "sending" && text.trim() !== "",
    send: async () => {
      const sent = text;
      // Text typed or swapped in while it flew stays.
      if ((await onSend(sent)) && typed.current === sent) setText("");
    },
  };
}
