import { Column, Row, Shape, Spacer, Surface } from "@expo/ui/jetpack-compose";
import {
  fillMaxWidth,
  padding,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { useState } from "react";
import { Code, Text } from "@/components/native/jetpack-compose/text";
import { Icon, Icons } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import type { MangaDetail } from "@/features/manga/utils/to-detail";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { TrackingSheet } from "../tracking-sheet";
import { useAddCheck } from "./hooks/use-add-check";
import { useTrackParam } from "./hooks/use-track-param";
import { useTrackingSummary } from "./hooks/use-tracking-summary";
import { TrackerLogos } from "./tracker-logos";

const CARD = Shape.RoundedCorner({
  cornerRadii: { topStart: 24, topEnd: 24, bottomStart: 24, bottomEnd: 24 },
});

/** A tonal card summing the entry up, or inviting one; the sheet edits it. */
export function Tracking({ manga }: { manga: MangaDetail }) {
  const [isPresented, setIsPresented] = useState(false);
  const { tracking, label, total, progress, percent } =
    useTrackingSummary(manga);
  useTrackParam(setIsPresented);
  const { add, dialog } = useAddCheck(manga, () => setIsPresented(true));
  const m3 = useThemeM3Colors();
  // At the end of the bar, which gives them its room; with no bar, above.
  const logos = <TrackerLogos mangaKey={manga.key} />;

  return (
    <>
      <Surface
        color={m3.surfaceContainerHigh}
        shape={CARD}
        onClick={() => void add()}
        modifiers={[fillMaxWidth()]}
      >
        {label ? (
          <Column
            verticalArrangement={{ spacedBy: 8 }}
            modifiers={[fillMaxWidth(), padding(16, 16, 16, 16)]}
          >
            <Row
              verticalAlignment="center"
              horizontalArrangement={{ spacedBy: 8 }}
            >
              <Text>{label}</Text>
              <Spacer modifiers={[weight(1)]} />
              {!total && logos}
              <Code>
                {progress}
                {!!total && `/${total}`}
              </Code>
              {!!total && (
                <Text
                  style={{ typography: "bodySmall" }}
                  color={m3.onSurfaceVariant}
                >
                  {percent}%
                </Text>
              )}
              <Icon name={Icons.chevronRight} color={m3.primary} />
            </Row>
            {!!total && (
              <Row
                verticalAlignment="center"
                horizontalArrangement={{ spacedBy: 12 }}
              >
                <Column modifiers={[weight(1)]}>
                  <Progress value={percent} />
                </Column>
                {logos}
              </Row>
            )}
          </Column>
        ) : (
          <Row
            verticalAlignment="center"
            horizontalArrangement={{ spacedBy: 8 }}
            modifiers={[fillMaxWidth(), padding(16, 16, 16, 16)]}
          >
            <Text>Add to list</Text>
            <Spacer modifiers={[weight(1)]} />
            <Icon name={Icons.add} color={m3.primary} />
          </Row>
        )}
      </Surface>

      {dialog}
      <TrackingSheet
        isPresented={isPresented}
        manga={manga}
        tracking={tracking}
        onDismiss={() => setIsPresented(false)}
      />
    </>
  );
}
