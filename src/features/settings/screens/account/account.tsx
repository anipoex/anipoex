import { useState } from "react";
import { AccountSection } from "@/features/settings/components/account-section";
import { SettingsPage } from "@/features/settings/components/settings-page";
import { MangaUpdatesSection } from "./components/mangaupdates-section";
import { SignInSheet } from "./components/mangaupdates-section/sign-in-sheet";
import { SignOut } from "./components/sign-out";

export function Account() {
  const [signingIn, setSigningIn] = useState(false);

  return (
    <SettingsPage
      title="Account"
      overlays={
        <SignInSheet
          isPresented={signingIn}
          onDismiss={() => setSigningIn(false)}
        />
      }
    >
      <AccountSection />
      <SignOut />
      <MangaUpdatesSection onSignIn={() => setSigningIn(true)} />
    </SettingsPage>
  );
}
