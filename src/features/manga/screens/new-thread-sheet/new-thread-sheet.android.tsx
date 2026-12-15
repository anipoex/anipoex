import {
  Button,
  Column,
  IconButton,
  OutlinedTextField,
  Row,
  useNativeState,
} from "@expo/ui/jetpack-compose";
import {
  fillMaxWidth,
  padding,
  semantics,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GUTTER } from "@/components/native/constants";
import { heading } from "@/components/native/jetpack-compose/heading";
import { Text } from "@/components/native/jetpack-compose/text";
import { Dialog } from "@/components/ui/dialog";
import { Host } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { THREAD_LIMITS } from "@/features/manga/utils/threads";
import { useFontFamily } from "@/hooks/use-font";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { useNewThread } from "./hooks/use-new-thread";

export function NewThreadSheet() {
  const thread = useNewThread();
  const m3 = useThemeM3Colors();
  const insets = useSafeAreaInsets();
  const fontFamily = useFontFamily("normal");
  // Typing flows native → JS; nothing writes back.
  const title = useNativeState("");
  const body = useNativeState("");

  return (
    <Host className="flex-1">
      <Column
        verticalArrangement={{ spacedBy: 12 }}
        modifiers={[
          fillMaxWidth(),
          padding(GUTTER + insets.left, 8, GUTTER + insets.right, GUTTER),
        ]}
      >
        <Row
          verticalAlignment="center"
          horizontalArrangement={{ spacedBy: 8 }}
          modifiers={[fillMaxWidth()]}
        >
          <IconButton
            onClick={thread.guard(thread.close)}
            modifiers={[semantics({ contentDescription: "Cancel" })]}
          >
            <Icon name={Icons.close} color="inherit" />
          </IconButton>
          <Text
            style={{ typography: "titleLarge" }}
            modifiers={[weight(1), heading()]}
          >
            New thread
          </Text>
          <Button
            enabled={thread.canSend}
            onClick={thread.send}
            modifiers={[
              semantics({
                contentDescription: thread.hint
                  ? `Post. ${thread.hint}`
                  : "Post",
              }),
            ]}
          >
            <Text style={{ typography: "labelLarge" }}>
              {thread.sending ? "Posting…" : "Post"}
            </Text>
          </Button>
        </Row>
        <OutlinedTextField
          value={title}
          singleLine
          maxLength={THREAD_LIMITS.title[1]}
          textStyle={{ fontFamily }}
          keyboardOptions={{ capitalization: "sentences" }}
          onValueChange={thread.setTitle}
          modifiers={[fillMaxWidth()]}
        >
          <OutlinedTextField.Label>
            <Text>Title</Text>
          </OutlinedTextField.Label>
        </OutlinedTextField>
        <OutlinedTextField
          value={body}
          minLines={6}
          maxLines={8}
          maxLength={THREAD_LIMITS.body[1]}
          textStyle={{ fontFamily }}
          keyboardOptions={{ capitalization: "sentences" }}
          onValueChange={thread.setBody}
          modifiers={[fillMaxWidth()]}
        >
          <OutlinedTextField.Label>
            <Text>Post</Text>
          </OutlinedTextField.Label>
        </OutlinedTextField>
        <Text style={{ typography: "bodySmall" }} color={m3.onSurfaceVariant}>
          {thread.hint ?? ""}
        </Text>
        <Dialog {...thread.dialog} />
      </Column>
    </Host>
  );
}
