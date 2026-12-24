import { Image } from "expo-image";
import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { Dialog } from "@/components/ui/dialog";
import { mangaupdates } from "@/features/trackers/definitions";
import { useMangaUpdatesSection } from "./hooks/use-mangaupdates-section";

export interface MangaUpdatesSectionProps {
  /** Opens the sign-in form, which sits outside the page's list. */
  onSignIn: () => void;
}

/** The MangaUpdates account that this device's saves also go to. */
export function MangaUpdatesSection({ onSignIn }: MangaUpdatesSectionProps) {
  const account = useMangaUpdatesSection();

  return (
    <Frame>
      <Frame.Header>
        <Frame.Title>Also send saves to</Frame.Title>
      </Frame.Header>
      <Frame.Panel data-attached="column">
        <Frame.Row>
          <Frame.Media>
            <Image source={mangaupdates.logo} className="size-6" aria-hidden />
          </Frame.Media>
          <Frame.Content>
            <Frame.Title as="p">{mangaupdates.name}</Frame.Title>
            <Frame.Description
              className={
                account.expired
                  ? "text-destructive whitespace-normal!"
                  : "whitespace-normal!"
              }
            >
              {account.status}
            </Frame.Description>
          </Frame.Content>
          <Frame.Actions>
            {account.canSignOut && (
              <Button
                variant="ghost"
                onClick={account.signOut}
                aria-label="Sign out of MangaUpdates"
              >
                Sign out
              </Button>
            )}
            {account.canSignIn && (
              <Button
                variant="outline"
                onClick={onSignIn}
                aria-label="Sign in to MangaUpdates"
              >
                Sign in
              </Button>
            )}
          </Frame.Actions>
        </Frame.Row>
      </Frame.Panel>
      <Dialog {...account.dialog} />
    </Frame>
  );
}
