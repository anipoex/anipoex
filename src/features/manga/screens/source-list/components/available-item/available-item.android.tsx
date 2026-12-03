import { Column, FlowRow } from "@expo/ui/jetpack-compose";
import { align, padding, semantics } from "@expo/ui/jetpack-compose/modifiers";
import { useValue } from "@legendapp/state/react";
import { memo } from "react";
import { GUTTER } from "@/components/native/constants";
import {
  SEGMENTED_GAP,
  SegmentedListItem,
} from "@/components/native/jetpack-compose/segmented-list-item";
import { Text } from "@/components/native/jetpack-compose/text";
import { Badge } from "@/components/ui/badge";
import { RNHostView } from "@/components/ui/host";
import { ContextMenu } from "@/components/ui/menu";
import { SplitBadge } from "@/components/ui/split-badge";
import { sourceDownloads } from "@/features/downloads";
import { challenged$ } from "@/features/manga/state/challenged";
import { FAR_BEHIND_GAP } from "@/features/manga/utils/msu";
import { useThemeM3Colors } from "@/hooks/use-theme/use-theme.android";
import { useMatchUrl } from "../../hooks/use-match-url";
import { useSearching } from "../../hooks/use-searching";
import { useSourceOffset } from "../../hooks/use-source-offset";
import { useSourceScan } from "../../hooks/use-source-scan";
import {
  badgeKey,
  rowLabel,
  statusBadges,
  statusDetail,
} from "../../utils/row-content";
import { availableRowMenu } from "../../utils/row-menu";
import { sourceStatus } from "../../utils/source-status";
import { CloudflareLogo } from "../cloudflare-logo";
import { Rail } from "../rail";
import { Tile } from "../tile";
import type { AvailableItemProps } from "./available-item";

export const AvailableItem = memo(function AvailableItem({
  source,
  mangaKey,
  sources,
  read,
  openedAt,
  selected,
  index = 0,
  count = 1,
  actions,
  onSelect,
}: AvailableItemProps) {
  const m3 = useThemeM3Colors();
  const challenged = useValue(() => !!challenged$[source.id].get());
  const { probe, scanning, suspicious } = useSourceScan(
    mangaKey,
    source.id,
    sources,
  );
  const status = sourceStatus(
    probe,
    read,
    FAR_BEHIND_GAP,
    suspicious,
    openedAt,
  );
  const sourceOffset = useSourceOffset(mangaKey, source.id);
  const detail = statusDetail(status, probe && sourceOffset);
  const downloads = useValue(() =>
    sourceDownloads(Number(mangaKey), source.id),
  );
  const badges = statusBadges(status, scanning, downloads);
  // The last read's failure, hidden while the source is read again.
  const error = scanning ? undefined : probe?.error;
  const searching = useSearching(mangaKey, source.id);
  const url = useMatchUrl(mangaKey, source.id);
  // M3 single-select rows hold no second action: rescan and stop are in the menu.
  const menu = availableRowMenu({
    source,
    url,
    searching,
    scanning,
    error,
    actions,
    selected,
    suspicious,
    offsetEditable: sourceOffset.editable,
    withRescan: true,
  });

  return (
    <Column
      modifiers={[padding(GUTTER, index > 0 ? SEGMENTED_GAP : 0, GUTTER, 0)]}
    >
      <ContextMenu items={menu}>
        <SegmentedListItem
          index={index}
          // Its rail takes the group's closing corners when it shows.
          count={searching ? count + 1 : count}
          selected={selected}
          onPress={() => onSelect(source.id)}
          modifiers={[
            semantics({
              contentDescription: rowLabel(
                source.baseName ?? source.name,
                source.lang,
                badges,
                detail,
              ),
            }),
          ]}
        >
          <SegmentedListItem.Leading>
            <Tile source={source} loading={scanning} />
          </SegmentedListItem.Leading>
          <Text style={{ fontWeight: "500" }}>
            {source.baseName ?? source.name}
          </Text>
          <SegmentedListItem.Supporting>
            {/* Wraps at a large font, where a Row squeezed the last badges. */}
            <FlowRow
              horizontalArrangement={{ spacedBy: 6 }}
              verticalArrangement={{ spacedBy: 4 }}
            >
              {source.lang && <Badge>{source.lang.toUpperCase()}</Badge>}
              {challenged && (
                <RNHostView
                  matchContents
                  modifiers={[align("centerVertically")]}
                >
                  <CloudflareLogo />
                </RNHostView>
              )}
              {badges.map((badge) => (
                <SplitBadge key={badgeKey(badge)} {...badge} />
              ))}
              {detail.chapter && <Badge>{detail.chapter}</Badge>}
              {detail.pieces.length > 0 && (
                <Text
                  style={{ typography: "labelSmall", fontWeight: "400" }}
                  color={m3.onSurfaceVariant}
                >
                  {detail.pieces.join(" ")}
                </Text>
              )}
            </FlowRow>
          </SegmentedListItem.Supporting>
        </SegmentedListItem>
      </ContextMenu>
      <Rail
        mangaKey={mangaKey}
        mangaId={Number(mangaKey)}
        source={source}
        actions={actions}
        selected={selected}
        last={index === count - 1}
      />
    </Column>
  );
});
