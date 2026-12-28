import { Button, HStack, Section, Spacer, VStack } from "@expo/ui/swift-ui";
import {
  buttonStyle,
  fixedSize,
  foregroundStyle,
} from "@expo/ui/swift-ui/modifiers";
import { Computed } from "@legendapp/state/react";
import { useWindowDimensions } from "react-native";
import { ROW_FILL } from "@/components/native/swift-ui/constants";
import { Text } from "@/components/native/swift-ui/text";
import { Icon } from "@/components/ui/icon";
import { waitingIds } from "@/features/activity/utils/to-send";
import { resumeDownloads } from "@/features/downloads";
import { Overview } from "../overview";
import { COPY } from "./constants";
import type { StatusCardProps } from "./status-card";
import { sendingLine } from "./utils";

/** Its own Section, since Overview is one. */
export function StatusCard({ mode, modifiers }: StatusCardProps) {
  // At accessibility sizes Resume goes under the text, which gets the width
  const stacked = useWindowDimensions().fontScale >= 1.5;
  if (mode === "reading" || mode === "scans")
    return <Overview modifiers={modifiers} />;

  const { icon, title } = COPY[mode];
  const secondary = [foregroundStyle("secondary")];
  const resume = mode === "paused" && (
    <Button
      label="Resume"
      modifiers={[buttonStyle("borderless"), ...(stacked ? [] : [fixedSize()])]}
      onPress={resumeDownloads}
    />
  );

  return (
    <Section modifiers={modifiers}>
      <HStack spacing={12} modifiers={ROW_FILL}>
        <Icon name={icon} size={20} />
        <VStack alignment="leading" spacing={2}>
          <Text weight="medium">{title}</Text>
          {mode === "sending" ? (
            <Computed>
              {() => (
                <Text textStyle="subheadline" modifiers={secondary}>
                  {sendingLine(waitingIds())}
                </Text>
              )}
            </Computed>
          ) : (
            <Text textStyle="subheadline" modifiers={secondary}>
              {COPY[mode].description}
            </Text>
          )}
          {stacked && resume}
        </VStack>
        <Spacer />
        {!stacked && resume}
      </HStack>
    </Section>
  );
}
