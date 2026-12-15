import {
  Button,
  HStack,
  Spacer,
  TextField,
  useNativeState,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityAddTraits,
  accessibilityHint,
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
import { GUTTER } from "@/components/native/constants";
import { Text, useFont } from "@/components/native/swift-ui/text";
import { Dialog } from "@/components/ui/dialog";
import { Host } from "@/components/ui/host";
import { Icon, Icons } from "@/components/ui/icon";
import { SheetToastHost } from "@/components/ui/toast";
import { THREAD_LIMITS } from "@/features/manga/utils/threads";
import { useNewThread } from "./hooks/use-new-thread";

const FIELD = (font: ReturnType<typeof useFont>) => [
  font,
  padding({ horizontal: 14, vertical: 10 }),
  frame({ maxWidth: Infinity, alignment: "leading" }),
  glassEffect({
    glass: { variant: "regular", interactive: true },
    shape: "roundedRectangle",
    cornerRadius: 18,
  }),
];

export function NewThreadSheet() {
  const thread = useNewThread();
  const font = useFont();
  // Typing flows native → JS; nothing writes back.
  const title = useNativeState("");
  const body = useNativeState("");

  return (
    <>
      <Host className="flex-1">
        <VStack
          alignment="leading"
          spacing={12}
          modifiers={[
            // 10: the grabber's room, as the thread sheet leaves it.
            padding({ top: 10 + GUTTER, horizontal: GUTTER, bottom: GUTTER }),
          ]}
        >
          <HStack spacing={12}>
            <Button
              onPress={thread.close}
              modifiers={[
                buttonStyle("glass"),
                buttonBorderShape("circle"),
                labelStyle("iconOnly"),
                foregroundStyle("secondary"),
                accessibilityLabel("Cancel"),
              ]}
            >
              <Icon
                name={Icons.close}
                color="inherit"
                modifiers={[frame({ width: 20, height: 20 })]}
              />
            </Button>
            <Spacer />
            <Text
              textStyle="headline"
              modifiers={[accessibilityAddTraits(["isHeader"])]}
            >
              New thread
            </Text>
            <Spacer />
            <Button
              label={thread.sending ? "Posting…" : "Post"}
              onPress={thread.send}
              modifiers={[
                buttonStyle("borderedProminent"),
                buttonBorderShape("capsule"),
                disabled(!thread.canSend),
                accessibilityHint(thread.hint ?? ""),
              ]}
            />
          </HStack>
          <TextField
            text={title}
            placeholder="Title"
            maxLength={THREAD_LIMITS.title[1]}
            onTextChange={thread.setTitle}
            autoFocus
            modifiers={FIELD(font)}
          />
          <TextField
            text={body}
            placeholder="Post"
            axis="vertical"
            maxLength={THREAD_LIMITS.body[1]}
            onTextChange={thread.setBody}
            modifiers={[lineLimit(8, { reservesSpace: true }), ...FIELD(font)]}
          />
          <Text textStyle="footnote" modifiers={[foregroundStyle("secondary")]}>
            {thread.hint ?? ""}
          </Text>
          <Spacer />
        </VStack>
      </Host>
      <SheetToastHost />
      <Dialog {...thread.dialog} />
    </>
  );
}
