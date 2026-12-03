import { InfoPopover } from "@/components/ui/info-popover";
import { useSourceOffset } from "../hooks/use-source-offset";
import { seasonStart } from "../utils/season-start";

/** Where this season starts on the selected source, when it numbers on. */
export function SeasonStart({
  mangaKey,
  selectedId,
}: {
  mangaKey: string;
  selectedId: string | undefined;
}) {
  const { offset } = useSourceOffset(mangaKey, selectedId ?? "");
  const line = seasonStart(offset);
  return line ? <InfoPopover {...line} /> : null;
}
