import type { ProgressDoc } from "@/features/local-catalog/utils/files";
import type { TrackerId } from "../tracker";

/** Tracked series this device has never read, removed ones left out. */
export function missingSeries(
  tracker: TrackerId,
  progress: ProgressDoc["manga"] | undefined,
  cached: Record<string, unknown> | undefined,
) {
  const prefix = `${tracker}:`;
  return Object.entries(progress ?? {}).flatMap(([key, entry]) => {
    const id = key.startsWith(prefix) ? key.slice(prefix.length) : "";
    return /^\d+$/.test(id) && entry.status && !cached?.[id] ? [id] : [];
  });
}
