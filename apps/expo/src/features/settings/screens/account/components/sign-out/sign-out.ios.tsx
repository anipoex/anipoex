import { Button, HStack, Section } from "@expo/ui/swift-ui";
import { useFont } from "@/components/native/swift-ui/text";
import { Dialog } from "@/components/ui/dialog";
import { useSignOut } from "@/features/auth/hooks/use-sign-out";
import { useRowBackground } from "@/features/settings/hooks/use-row-background";

export function SignOut() {
  const buttonFont = useFont("body");
  const rowBackground = useRowBackground();
  const { start, dialog } = useSignOut();

  return (
    <Section modifiers={[rowBackground]}>
      <HStack>
        <Button
          label="Sign out"
          role="destructive"
          onPress={start}
          modifiers={[buttonFont]}
        />
        {/* On its own the list would give it an empty row. */}
        <Dialog {...dialog} alert />
      </HStack>
    </Section>
  );
}
