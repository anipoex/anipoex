import type { ProgressDoc } from "@/features/local-catalog/utils/files";
import { mangaupdates } from "../../definitions";

const PREFIX = `${mangaupdates.id}:`;

/** Tracked series this device has never read, removed ones left out. */
export function missingSeries(
  progress: ProgressDoc["manga"] | undefined,
  cached: Record<string, unknown> | undefined,
) {
  return Object.entries(progress ?? {}).flatMap(([key, entry]) => {
    const id = key.startsWith(PREFIX) ? key.slice(PREFIX.length) : "";
    return /^\d+$/.test(id) && entry.status && !cached?.[id] ? [id] : [];
  });
}
