import type { SemanticColor } from "@/components/ui/colors";
import type { ProviderProbe } from "@/features/manga/utils/msu";
import {
  classify,
  unreadInOrder,
} from "@/features/manga/utils/source-classify";

export type SourceStatus = {
  label: string;
  color: SemanticColor;
  chapter?: number;
  suspicious?: boolean;
  age?: string;
};

const ageOf = (ms: number) => {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
};

/**
 * What a source row says about its probe: derived on render, so a read
 * chapter changes it without a rescan.
 */
export function sourceStatus(
  probe: ProviderProbe | undefined,
  read: number,
  gap: number,
  suspicious: boolean,
  now: number,
): SourceStatus {
  if (!probe) return { label: "not scanned", color: "secondary" };
  const age = ageOf(now - probe.updatedAt);
  if (!probe.matched)
    return probe.errored
      ? { label: "error", color: "destructive", age }
      : { label: "no match", color: "warning", age };
  const unread = unreadInOrder(probe, read);
  const outdated =
    classify(read, probe.latest, probe.count, probe.errored, gap) ===
    "outdated";
  // The read chapters it lacks: at 189.5 with 190 read, one.
  const behind = outdated ? 0 : Math.ceil(read - probe.latest);
  return {
    label: behind > 0 ? `-${behind}` : `+${unread}`,
    // Past the gap it's info, as on its excluded badge: apart from a no
    // match or a suspicious list.
    color: suspicious
      ? "warning"
      : outdated
        ? "info"
        : behind > 0
          ? "warning"
          : unread > 0
            ? "success"
            : "secondary",
    chapter: probe.latest,
    suspicious,
    age,
  };
}
