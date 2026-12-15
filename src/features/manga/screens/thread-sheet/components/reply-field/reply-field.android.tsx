import {
  Column,
  FilledIconButton,
  IconButton,
  OutlinedTextField,
  Row,
  TextButton,
  type TextFieldRef,
  useNativeState,
} from "@expo/ui/jetpack-compose";
import { padding, semantics, weight } from "@expo/ui/jetpack-compose/modifiers";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GUTTER } from "@/components/native/constants";
import { Text } from "@/components/native/jetpack-compose/text";
import { Host } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { Loader } from "@/components/ui/loader";
import { wrapSpoiler } from "@/features/manga/utils/threads";
import { useFontFamily } from "@/hooks/use-font";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { useDraft } from "./hooks/use-draft";
import type { ReplyFieldProps } from "./reply-field";
import { fieldCopy, MAX_LENGTH } from "./utils";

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
  const m3 = useThemeM3Colors();
  const insets = useSafeAreaInsets();
  const [text, setTextState] = useState("");
  const native = useNativeState("");
  // The cursor as typing left it; null until the field reports one.
  const cursor = useRef<{ start: number; end: number } | null>(null);
  const field = useRef<TextFieldRef>(null);
  const fontFamily = useFontFamily("normal");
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
  // Centers the 48dp buttons on the 56dp field's last line.
  const lift = padding(0, 0, 0, 4);
  const sides = padding(GUTTER + insets.left, 0, GUTTER + insets.right, 0);

  useEffect(() => {
    if (focusKey) void field.current?.focus();
  }, [focusKey]);

  if (notice)
    return (
      <Host matchContents={{ vertical: true }}>
        <Row
          verticalAlignment="center"
          horizontalArrangement={{ spacedBy: 8 }}
          modifiers={[
            padding(
              GUTTER + insets.left,
              12,
              GUTTER + insets.right,
              12 + insets.bottom,
            ),
          ]}
        >
          <Icon name={Icons.lock} size={16} color={m3.onSurfaceVariant} />
          <Text
            style={{ typography: "bodyMedium" }}
            color={m3.onSurfaceVariant}
            modifiers={[weight(1)]}
          >
            {notice}
          </Text>
        </Row>
      </Host>
    );

  const spoiler = () => {
    const { start, end } = cursor.current ?? {
      start: text.length,
      end: text.length,
    };
    const next = wrapSpoiler(text, start, end);
    setText(next.text);
    void field.current?.focus();
    void field.current?.setSelection(next.cursor, next.cursor);
  };

  return (
    <>
      <View style={{ height: GUTTER }} />
      {/* A Host of its own: a Host draws its content from the top of its old
          frame until it resizes, so the field jumped as the bar left. */}
      {copy.bar ? (
        <Host matchContents={{ vertical: true }}>
          <Row
            verticalAlignment="center"
            horizontalArrangement={{ spacedBy: 4 }}
            modifiers={[sides]}
          >
            <Icon
              name={target.kind === "edit" ? Icons.edit : Icons.reply}
              size={16}
              color={m3.onSurfaceVariant}
            />
            <Text
              style={{ typography: "labelLarge" }}
              color={m3.onSurfaceVariant}
              maxLines={1}
              overflow="ellipsis"
              modifiers={[weight(1)]}
            >
              {copy.bar}
            </Text>
            <IconButton
              onClick={onCancel}
              modifiers={[semantics({ contentDescription: copy.cancel })]}
            >
              <Icon name={Icons.close} color="inherit" />
            </IconButton>
          </Row>
        </Host>
      ) : null}
      <Host matchContents={{ vertical: true }}>
        {/* The status row stays mounted, so its empty line is the bottom gap. */}
        <Column modifiers={[padding(0, 0, 0, insets.bottom)]}>
          <Row
            verticalAlignment="bottom"
            horizontalArrangement={{ spacedBy: 4 }}
            modifiers={[
              padding(
                GUTTER - 8 + insets.left,
                0,
                GUTTER - 4 + insets.right,
                0,
              ),
            ]}
          >
            <IconButton
              onClick={spoiler}
              modifiers={[
                lift,
                semantics({ contentDescription: "Add a spoiler" }),
              ]}
            >
              <Icon name={Icons.spoiler} color="inherit" />
            </IconButton>
            <OutlinedTextField
              ref={field}
              value={native}
              onSelectionChange={(range) => {
                cursor.current = range;
              }}
              maxLines={6}
              maxLength={MAX_LENGTH}
              textStyle={{ fontFamily }}
              keyboardOptions={{ capitalization: "sentences" }}
              onValueChange={setTextState}
              modifiers={[weight(1)]}
            >
              <OutlinedTextField.Placeholder>
                <Text>{copy.placeholder}</Text>
              </OutlinedTextField.Placeholder>
            </OutlinedTextField>
            <FilledIconButton
              enabled={canSend}
              onClick={() => void send()}
              modifiers={[lift, semantics({ contentDescription: copy.send })]}
            >
              {status === "sending" ? (
                <Loader size="sm" />
              ) : (
                <Icon name={Icons.send} color="inherit" />
              )}
            </FilledIconButton>
          </Row>
          <Row
            verticalAlignment="center"
            horizontalArrangement={{ spacedBy: 4 }}
            modifiers={[sides]}
          >
            <Text
              style={{ typography: "bodySmall" }}
              color={status === "failed" ? m3.error : m3.onSurfaceVariant}
            >
              {copy.status ?? ""}
            </Text>
            {status === "failed" && online ? (
              <TextButton onClick={() => void send()}>
                <Text style={{ typography: "labelLarge" }}>Retry</Text>
              </TextButton>
            ) : null}
          </Row>
        </Column>
      </Host>
    </>
  );
}
