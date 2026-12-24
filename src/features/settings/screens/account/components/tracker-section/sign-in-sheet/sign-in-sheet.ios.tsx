import {
  Button,
  SecureField,
  type SecureFieldRef,
  TextField,
  useNativeState,
  VStack,
} from "@expo/ui/swift-ui";
import {
  accessibilityHidden,
  accessibilityLabel,
  autocorrectionDisabled,
  buttonBorderShape,
  buttonStyle,
  controlSize,
  disabled,
  fixedSize,
  foregroundStyle,
  frame,
  onSubmit,
  padding,
  submitLabel,
  textContentType,
  textInputAutocapitalization,
} from "@expo/ui/swift-ui/modifiers";
import { useRef } from "react";
import { SheetHeader } from "@/components/blocks/sheet-header";
import { Text, useFont } from "@/components/native/swift-ui/text";
import { TextFieldGroup } from "@/components/native/swift-ui/text-field-group";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import type { Tracker } from "@/features/trackers/tracker";
import { useThemeColor } from "@/hooks/use-theme-color";
import { signInHint, signInTitle } from "./constants";
import { useSignIn } from "./hooks/use-sign-in";
import type { SignInSheetProps } from "./sign-in-sheet";

function Form({ tracker, onDone }: { tracker: Tracker; onDone: () => void }) {
  const form = useSignIn(tracker, onDone);
  const username = useNativeState("");
  const password = useNativeState("");
  const passwordField = useRef<SecureFieldRef>(null);
  const font = useFont();
  const destructive = useThemeColor("destructive");

  return (
    <VStack
      alignment="leading"
      spacing={14}
      modifiers={[
        padding({ horizontal: 16, bottom: 16 }),
        frame({ maxWidth: Infinity }),
      ]}
    >
      <Text
        textStyle="subheadline"
        modifiers={[
          foregroundStyle("secondary"),
          fixedSize({ horizontal: false, vertical: true }),
        ]}
      >
        {signInHint(tracker.name)}
      </Text>
      <TextFieldGroup>
        <TextField
          text={username}
          placeholder="Username"
          onTextChange={form.setUsername}
          modifiers={[
            accessibilityLabel("Username"),
            textContentType("username"),
            textInputAutocapitalization("never"),
            autocorrectionDisabled(),
            submitLabel("next"),
            onSubmit(() => void passwordField.current?.focus()),
            font,
          ]}
        />
      </TextFieldGroup>
      <TextFieldGroup>
        <SecureField
          ref={passwordField}
          text={password}
          placeholder="Password"
          onTextChange={form.setPassword}
          modifiers={[
            accessibilityLabel("Password"),
            textContentType("password"),
            submitLabel("go"),
            onSubmit(() => void form.submit()),
            font,
          ]}
        />
      </TextFieldGroup>
      {/* Always there: the open sheet doesn't grow for a new line. */}
      <Text
        textStyle="subheadline"
        modifiers={[
          foregroundStyle(destructive),
          accessibilityHidden(!form.error),
        ]}
      >
        {form.error ?? " "}
      </Text>
      <Button
        onPress={() => void form.submit()}
        modifiers={[
          buttonStyle("borderedProminent"),
          buttonBorderShape("capsule"),
          controlSize("large"),
          disabled(!form.canSubmit),
        ]}
      >
        <Text modifiers={[frame({ maxWidth: Infinity })]}>
          {form.busy ? "Signing in…" : "Sign in"}
        </Text>
      </Button>
    </VStack>
  );
}

export function SignInSheet({
  tracker,
  isPresented,
  onDismiss,
}: SignInSheetProps) {
  return (
    <BottomSheet isPresented={isPresented} onDismiss={onDismiss}>
      <SheetHeader title={signInTitle(tracker.name)} />
      {/* Remade as it closes: a mounted sheet would keep the password. */}
      <Form tracker={tracker} key={String(isPresented)} onDone={onDismiss} />
    </BottomSheet>
  );
}
