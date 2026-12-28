import { Computed, useValue } from "@legendapp/state/react";
import { Image } from "expo-image";
import { router } from "expo-router";
import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { memo } from "react";
import { View } from "react-native";
import { Icon, Icons } from "@/components/ui/icon";
import { ContextMenu } from "@/components/ui/menu";
import { Progress } from "@/components/ui/progress";
import { MarkRail } from "@/features/manga/components/mark-rail";
import { activeScans$ } from "@/features/manga/state/active-scans";
import { mangaHref } from "@/features/manga/utils/manga-key";
import { orderMarks } from "@/features/manga/utils/scan-activity/utils/marks";
import { stopManga } from "../../utils/actions";
import { scanProgress } from "../../utils/progress";
import { runningMenu } from "../../utils/row-menu";
import { expanded$, toggleExpanded } from "../../utils/state";

export interface RunningItemProps {
  mangaId: string;
  /**
   * Its place in the section, for its corners.
   * @platform android
   */
  index?: number;
  /** @platform android */
  count?: number;
}

/** A manga being scanned; a tap shows its sources under it. */
export const RunningItem = memo(function RunningItem({
  mangaId,
}: RunningItemProps) {
  const scan$ = activeScans$[mangaId];
  const name = useValue(scan$.name);
  const cover = useValue(scan$.cover);
  const expanded = useValue(() => !!expanded$[mangaId].get());
  const key = useValue(scan$.key);
  if (!key) return null;
  const open = () => router.navigate(mangaHref(key));

  return (
    <View>
      <View>
        <ContextMenu items={runningMenu(key, { expanded, open })}>
          <Frame.Row
            onClick={() => toggleExpanded(mangaId)}
            aria-expanded={expanded}
            className="pe-27"
          >
            <Frame.Media>
              <Image
                source={cover}
                contentFit="cover"
                className="aspect-2/3 w-8 rounded-sm"
              />
            </Frame.Media>
            <Frame.Content>
              <Frame.Title as="p">{name}</Frame.Title>
              <Computed>
                {() => {
                  const marks = Object.values(scan$.marks.get() ?? {});
                  const { value, line } = scanProgress(marks);
                  return (
                    <>
                      {/* Expanded, the source rows below show the same. */}
                      {!expanded && <MarkRail marks={orderMarks(marks)} />}
                      <Progress
                        label={line}
                        value={value}
                        maxValue={1}
                        size="sm"
                      />
                    </>
                  );
                }}
              </Computed>
            </Frame.Content>
          </Frame.Row>
        </ContextMenu>
        <Frame.Actions className="absolute inset-y-0 inset-e-4">
          <Button
            size="icon"
            variant="ghost"
            onClick={open}
            aria-label={`Open ${name}`}
          >
            <Icon name={Icons.openExternal} />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            onClick={() => stopManga(key)}
            aria-label={`Stop scanning ${name}`}
          >
            <Icon name={Icons.stop} className="text-destructive" />
          </Button>
        </Frame.Actions>
      </View>
    </View>
  );
});
