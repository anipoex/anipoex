import { useState } from "react";
import { AccountSection } from "@/features/settings/components/account-section";
import { SettingsPage } from "@/features/settings/components/settings-page";
import { trackers } from "@/features/trackers/registry";
import { SignOut } from "./components/sign-out";
import { TrackerSection } from "./components/tracker-section";
import { SignInSheet } from "./components/tracker-section/sign-in-sheet";

export function Account() {
  const [signingIn, setSigningIn] = useState(false);
  // Kept as the sheet closes, so its title doesn't change as it leaves.
  const [tracker, setTracker] = useState(trackers[0]);

  return (
    <SettingsPage
      title="Account"
      overlays={
        <SignInSheet
          tracker={tracker}
          isPresented={signingIn}
          onDismiss={() => setSigningIn(false)}
        />
      }
    >
      <AccountSection />
      <SignOut />
      {trackers.map((site) => (
        <TrackerSection
          key={site.id}
          tracker={site}
          onSignIn={() => {
            setTracker(site);
            setSigningIn(true);
          }}
        />
      ))}
    </SettingsPage>
  );
}
