import {
  Button,
  Column,
  OutlinedTextField,
  useNativeState,
} from "@expo/ui/jetpack-compose";
import {
  fillMaxWidth,
  padding,
  semantics,
  verticalScroll,
} from "@expo/ui/jetpack-compose/modifiers";
import { SheetHeader } from "@/components/blocks/sheet-header";
import { Text } from "@/components/native/jetpack-compose/text";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import type { Tracker } from "@/features/trackers/tracker";
import { useFontFamily } from "@/hooks/use-font";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { signInHint, signInTitle } from "./constants";
import { useSignIn } from "./hooks/use-sign-in";
import type { SignInSheetProps } from "./sign-in-sheet";

function Form({ tracker, onDone }: { tracker: Tracker; onDone: () => void }) {
  const form = useSignIn(tracker, onDone);
  const username = useNativeState("");
  const password = useNativeState("");
  const fontFamily = useFontFamily("normal");
  const m3 = useThemeM3Colors();

  return (
    <Column
      verticalArrangement={{ spacedBy: 12 }}
      modifiers={[fillMaxWidth(), verticalScroll(), padding(16, 0, 16, 16)]}
    >
      <Text style={{ typography: "bodyMedium" }} color={m3.onSurfaceVariant}>
        {signInHint(tracker.name)}
      </Text>
      <OutlinedTextField
        value={username}
        singleLine
        textStyle={{ fontFamily }}
        keyboardOptions={{
          capitalization: "none",
          autoCorrectEnabled: false,
          imeAction: "next",
        }}
        onValueChange={form.setUsername}
        modifiers={[fillMaxWidth(), semantics({ contentType: "username" })]}
      >
        <OutlinedTextField.Label>
          <Text>Username</Text>
        </OutlinedTextField.Label>
      </OutlinedTextField>
      <OutlinedTextField
        value={password}
        singleLine
        visualTransformation="password"
        isError={!!form.error}
        textStyle={{ fontFamily }}
        keyboardOptions={{
          keyboardType: "password",
          capitalization: "none",
          autoCorrectEnabled: false,
          imeAction: "go",
        }}
        keyboardActions={{ onGo: () => void form.submit() }}
        onValueChange={form.setPassword}
        modifiers={[fillMaxWidth(), semantics({ contentType: "password" })]}
      >
        <OutlinedTextField.Label>
          <Text>Password</Text>
        </OutlinedTextField.Label>
        {/* Kept mounted: a slot added later doesn't show. */}
        <OutlinedTextField.SupportingText>
          <Text style={{ typography: "bodySmall" }}>{form.error ?? ""}</Text>
        </OutlinedTextField.SupportingText>
      </OutlinedTextField>
      <Button
        enabled={form.canSubmit}
        onClick={() => void form.submit()}
        modifiers={[fillMaxWidth()]}
      >
        <Text style={{ typography: "labelLarge" }}>
          {form.busy ? "Signing in…" : "Sign in"}
        </Text>
      </Button>
    </Column>
  );
}

export function SignInSheet({
  tracker,
  isPresented,
  onDismiss,
}: SignInSheetProps) {
  return (
    <BottomSheet isPresented={isPresented} onDismiss={onDismiss} expanded>
      <SheetHeader title={signInTitle(tracker.name)} />
      {/* Remade as it closes: a mounted sheet would keep the password. */}
      <Form tracker={tracker} key={String(isPresented)} onDone={onDismiss} />
    </BottomSheet>
  );
}
