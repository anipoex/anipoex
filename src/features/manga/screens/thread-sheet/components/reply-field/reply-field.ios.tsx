import {
  Button,
  HStack,
  Spacer,
  TextField,
  type TextFieldRef,
  useNativeState,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityLabel,
  buttonBorderShape,
  buttonStyle,
  disabled,
  foregroundStyle,
  frame,
  glassEffect,
  labelStyle,
  lineLimit,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { useEffect, useRef, useState } from "react";
import { GUTTER } from "@/components/native/constants";
import { Text, useFont } from "@/components/native/swift-ui/text";
import { Icon, Icons, sfSymbol } from "@/components/ui/icon";
import { wrapSpoiler } from "@/features/manga/utils/threads";
import { useThemeColor } from "@/hooks/use-theme-color";
import { useDraft } from "./hooks/use-draft";
import type { ReplyFieldProps } from "./reply-field";
import { fieldCopy, MAX_LENGTH } from "./utils";

const BUTTON = 36;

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
  const [text, setTextState] = useState("");
  const native = useNativeState("");
  // The cursor as typing left it; null until the field reports one.
  const cursor = useRef<{ start: number; end: number } | null>(null);
  const field = useRef<TextFieldRef>(null);
  const font = useFont();
  const destructive = useThemeColor("destructive");
  // Typing flows native → JS; only code writes JS → native.
  const setText = (next: string) => {
    setTextState(next);
    native.value = next;
  };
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

  useEffect(() => {
    if (focusKey) void field.current?.focus();
  }, [focusKey]);

  if (notice)
    return (
      <HStack
        spacing={8}
        modifiers={[padding({ horizontal: GUTTER, vertical: 12 })]}
      >
        <Icon name={Icons.lock} size={14} muted />
        <Text textStyle="footnote" modifiers={[foregroundStyle("secondary")]}>
          {notice}
        </Text>
        <Spacer />
      </HStack>
    );

  const spoiler = () => {
    const { start, end } = cursor.current ?? {
      start: text.length,
      end: text.length,
    };
    const next = wrapSpoiler(text, start, end);
    setText(next.text);
    void field.current?.setSelection(next.cursor, next.cursor);
  };

  return (
    <VStack
      alignment="leading"
      spacing={8}
      modifiers={[padding({ all: GUTTER })]}
    >
      {copy.bar && (
        <HStack spacing={6}>
          <Icon
            name={target.kind === "edit" ? Icons.edit : Icons.reply}
            size={13}
            muted
          />
          <Text
            textStyle="footnote"
            modifiers={[foregroundStyle("secondary"), lineLimit(1)]}
          >
            {copy.bar}
          </Text>
          <Spacer />
          <Button
            label={copy.cancel}
            systemImage="xmark.circle.fill"
            onPress={onCancel}
            modifiers={[
              labelStyle("iconOnly"),
              buttonStyle("plain"),
              foregroundStyle("secondary"),
            ]}
          />
        </HStack>
      )}
      <HStack alignment="bottom" spacing={8}>
        <Button
          label="Add a spoiler"
          systemImage={sfSymbol(Icons.spoiler)}
          onPress={spoiler}
          modifiers={[
            labelStyle("iconOnly"),
            buttonStyle("plain"),
            foregroundStyle("secondary"),
            frame({ width: BUTTON, height: BUTTON }),
            glassEffect({
              glass: { variant: "regular", interactive: true },
              shape: "circle",
            }),
          ]}
        />
        <TextField
          ref={field}
          text={native}
          onSelectionChange={(range) => {
            cursor.current = range;
          }}
          axis="vertical"
          maxLength={MAX_LENGTH}
          placeholder={copy.placeholder}
          onTextChange={setTextState}
          modifiers={[
            lineLimit(6),
            font,
            padding({ horizontal: 14, vertical: 8 }),
            frame({ maxWidth: Infinity, minHeight: BUTTON }),
            glassEffect({
              glass: { variant: "regular", interactive: true },
              shape: "roundedRectangle",
              cornerRadius: BUTTON / 2,
            }),
          ]}
        />
        <Button
          label={copy.send}
          systemImage={sfSymbol(Icons.send)}
          onPress={() => void send()}
          modifiers={[
            labelStyle("iconOnly"),
            buttonStyle("borderedProminent"),
            buttonBorderShape("circle"),
            frame({ height: BUTTON }),
            disabled(!canSend),
            accessibilityLabel(copy.send),
          ]}
        />
      </HStack>
      {copy.status && (
        <HStack spacing={4}>
          <Text
            textStyle="footnote"
            modifiers={[
              foregroundStyle(status === "failed" ? destructive : "secondary"),
            ]}
          >
            {copy.status}
          </Text>
          {status === "failed" && online && (
            <Button
              label="Retry"
              onPress={() => void send()}
              modifiers={[buttonStyle("borderless")]}
            />
          )}
        </HStack>
      )}
    </VStack>
  );
}
