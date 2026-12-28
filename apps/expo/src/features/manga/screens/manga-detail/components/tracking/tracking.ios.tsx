import { Button, HStack, Spacer, VStack } from "@expo/ui/swift-ui";
import {
  buttonBorderShape,
  buttonStyle,
  foregroundStyle,
  padding,
} from "@expo/ui/swift-ui/modifiers";
import { useState } from "react";
import { Code, Text } from "@/components/native/swift-ui/text";
import { Icon, Icons } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { TrackingSheet } from "../tracking-sheet";
import { useAddCheck } from "./hooks/use-add-check";
import { useTrackParam } from "./hooks/use-track-param";
import { useTrackingSummary } from "./hooks/use-tracking-summary";
import { TrackerLogos } from "./tracker-logos";

/** A glass button summing the entry up, or inviting one; the sheet edits it. */
export function Tracking({ manga }: { manga: MangaDetail }) {
  const [isPresented, setIsPresented] = useState(false);
  const { tracking, label, total, progress, percent } =
    useTrackingSummary(manga);
  useTrackParam(setIsPresented);
  const { add, dialog } = useAddCheck(manga, () => setIsPresented(true));
  const fgPrimary = foregroundStyle("primary");
  // At the end of the bar, which gives them its room; with no bar, above.
  const logos = <TrackerLogos mangaKey={manga.key} />;

  return (
    // One slot in the header's stack: the sheet alone took a gap of its own.
    <VStack spacing={0}>
      <Button
        onPress={() => void add()}
        // The season card's corner under it, not a capsule.
        modifiers={[
          buttonStyle("glass"),
          buttonBorderShape("roundedRectangle", 24),
        ]}
      >
        {label ? (
          <VStack
            alignment="leading"
            spacing={8}
            modifiers={[padding({ all: 16 })]}
          >
            <HStack spacing={8}>
              <Text modifiers={[fgPrimary]}>{label}</Text>
              <Spacer />
              {!total && logos}
              <Code modifiers={[fgPrimary]}>
                {progress}
                {!!total && `/${total}`}
              </Code>
              {!!total && (
                <Text
                  textStyle="caption"
                  modifiers={[foregroundStyle("secondary")]}
                >
                  {percent}%
                </Text>
              )}
              <Icon name={Icons.chevronRight} color="inherit" />
            </HStack>
            {!!total && (
              <HStack spacing={12}>
                <Progress value={percent} />
                {logos}
              </HStack>
            )}
          </VStack>
        ) : (
          <HStack spacing={8} modifiers={[padding({ all: 16 })]}>
            <Text modifiers={[fgPrimary]}>Add to list</Text>
            <Spacer />
            <Icon name={Icons.add} color="inherit" />
          </HStack>
        )}
      </Button>

      {dialog}
      <TrackingSheet
        isPresented={isPresented}
        manga={manga}
        tracking={tracking}
        onDismiss={() => setIsPresented(false)}
      />
    </VStack>
  );
}
