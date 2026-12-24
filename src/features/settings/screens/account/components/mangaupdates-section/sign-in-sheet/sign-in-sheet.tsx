import { Typography } from "panelui-native/components/typography";
import { Button } from "panelui-web/button";
import { Field } from "panelui-web/field";
import { Input } from "panelui-web/input";
import { Sheet } from "panelui-web/sheet";
import { SheetHeader } from "@/components/blocks/sheet-header";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { SIGN_IN_HINT, SIGN_IN_TITLE } from "./constants";
import { useSignIn } from "./hooks/use-sign-in";

export interface SignInSheetProps {
  isPresented: boolean;
  onDismiss: () => void;
}

function Form({ onDone }: { onDone: () => void }) {
  const form = useSignIn(onDone);

  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void form.submit();
      }}
    >
      <Typography type="body-sm" muted>
        {SIGN_IN_HINT}
      </Typography>
      <Field>
        <Field.Label>Username</Field.Label>
        <Input
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          onChange={(event) => form.setUsername(event.target.value)}
        />
      </Field>
      <Field invalid={!!form.error}>
        <Field.Label>Password</Field.Label>
        <Input
          type="password"
          autoComplete="current-password"
          onChange={(event) => form.setPassword(event.target.value)}
        />
        <Field.Error match={!!form.error}>{form.error}</Field.Error>
      </Field>
      <Button type="submit" disabled={!form.canSubmit}>
        {form.busy ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

/** MangaUpdates has no browser sign-in: its username and password, once. */
export function SignInSheet({ isPresented, onDismiss }: SignInSheetProps) {
  return (
    <BottomSheet isPresented={isPresented} onDismiss={onDismiss}>
      <SheetHeader title={SIGN_IN_TITLE} />
      <Sheet.Body className="px-4 pb-4">
        <Form onDone={onDismiss} />
      </Sheet.Body>
    </BottomSheet>
  );
}
